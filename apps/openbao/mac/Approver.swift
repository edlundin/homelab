// Shows a Touch ID prompt on the Mac when an agent asks for access, and sends the answer to the
// approver service. Built and installed by mac/install.sh.
import CoreGraphics
import CryptoKit
import Foundation
import LocalAuthentication

setvbuf(stdout, nil, _IOLBF, 0)
let service = URL(string: "https://bao.oisd.dev/approver/")!
let keyFile = URL.applicationSupportDirectory.appending(path: "Approver/key")

struct Request: Decodable {
    let machine, kind, ttl, reason, command: String
}
struct Waiting: Decodable {
    let accessor, challenge: String?
    let request: Request?
}
struct Status: Decodable { let open: Bool }

/// The file holds a handle that only this Mac's Secure Enclave can use, and only after Touch ID, Apple
/// Watch or the password.
func loadKey() throws -> Data {
    if let saved = try? Data(contentsOf: keyFile) { return saved }
    var error: Unmanaged<CFError>?
    guard let access = SecAccessControlCreateWithFlags(
        nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly, [.privateKeyUsage, .userPresence], &error)
    else { throw error!.takeRetainedValue() }
    let handle = try SecureEnclave.P256.Signing.PrivateKey(accessControl: access).dataRepresentation
    try FileManager.default.createDirectory(at: keyFile.deletingLastPathComponent(), withIntermediateDirectories: true)
    try handle.write(to: keyFile, options: .withoutOverwriting)
    try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: keyFile.path)
    return handle
}

func post<Answer: Decodable>(_ path: String, _ body: [String: Any], timeout: TimeInterval = 15) async throws -> Answer {
    var request = URLRequest(url: service.appending(path: path), timeoutInterval: timeout)
    request.httpMethod = "POST"
    request.httpBody = try JSONSerialization.data(withJSONObject: body)
    let (data, response) = try await URLSession.shared.data(for: request)
    guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
    return try JSONDecoder().decode(Answer.self, from: data)
}

/// Whether nobody would see a prompt here, so that the phone should ring at once.
func isAway() -> Bool {
    guard let session = CGSessionCopyCurrentDictionary() as? [String: Any] else { return true }
    if session["CGSSessionScreenIsLocked"] as? Bool == true { return true }
    // kCGAnyInputEventType, which Swift does not import. Reading the screen for 2 minutes is not being away.
    return CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: CGEventType(rawValue: ~0)!) >= 120
}

func describe(_ request: Request) -> String {
    let access = switch request.kind {
    case "git": "sign Git commits"
    case "ssh": "log in to your servers"
    default: "run anything as root"
    }
    let count = Int(request.ttl.dropLast()), unit = ["h": "hour", "m": "minute", "s": "second"][request.ttl.suffix(1)]
    let time = count.flatMap { count in unit.map { "\(count) \($0)\(count == 1 ? "" : "s")" } } ?? request.ttl
    // Text from an agent must not be able to add lines that look like part of the prompt.
    let claim = String(String.UnicodeScalarView((request.command.isEmpty ? request.reason : request.command).unicodeScalars.map {
        CharacterSet.controlCharacters.contains($0) || CharacterSet.newlines.contains($0) ? " " : $0
    })).prefix(140)
    return "let \(request.machine) \(access) for \(time). It says this is for: \(claim)"
}

func ask(_ request: Request, accessor: String, challenge: String, handle: Data) async {
    nonisolated(unsafe) let context = LAContext()
    // Closes the prompt when the phone was faster or the request ran out.
    let watch = Task {
        while true {
            try await Task.sleep(for: .seconds(2))
            if let status: Status = try? await post("status", ["accessor": accessor]), !status.open { return context.invalidate() }
        }
    }
    defer { watch.cancel(); context.invalidate() }
    do {
        try await context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: describe(request))
        let key = try SecureEnclave.P256.Signing.PrivateKey(dataRepresentation: handle, authenticationContext: context)
        let signature = try key.signature(for: Data("openbao-approver\napprove \(accessor)\n\(challenge)".utf8))
        let _: [String: Bool] = try await post("approve", ["accessor": accessor, "mac": [
            "key": key.publicKey.rawRepresentation.base64EncodedString(), "challenge": challenge,
            "signature": signature.derRepresentation.base64EncodedString(),
        ]])
        print("\(Date.now.formatted(.iso8601)) approved \(request.machine) \(request.kind)")
    } catch let error as LAError where error.code == .userCancel {
        // A "no" here should not make the phone ring next.
        let _: [String: Bool]? = try? await post("dismiss", ["accessor": accessor])
        print("\(Date.now.formatted(.iso8601)) refused \(request.machine) \(request.kind)")
    } catch {
        print("\(Date.now.formatted(.iso8601)) no answer for \(request.machine) \(request.kind): \(error.localizedDescription)")
    }
}

let handle = try loadKey()
if CommandLine.arguments.contains("--public-key") {
    print(try SecureEnclave.P256.Signing.PrivateKey(dataRepresentation: handle).publicKey.rawRepresentation.base64EncodedString())
    exit(0)
}
var seen: [String] = []
while true {
    do {
        // The service answers after 25 seconds if nothing comes in.
        let next: Waiting = try await post("wait", ["away": isAway(), "seen": seen], timeout: 40)
        if let accessor = next.accessor, let challenge = next.challenge, let request = next.request {
            seen = (seen + [accessor]).suffix(50)
            await ask(request, accessor: accessor, challenge: challenge, handle: handle)
        }
    } catch {
        // No network, or the service restarts.
        try? await Task.sleep(for: .seconds(5))
    }
}
