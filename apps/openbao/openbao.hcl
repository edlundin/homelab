ui           = false
api_addr     = "https://bao.oisd.dev"
cluster_addr = "https://127.0.0.1:8201"

# Only inside the pod: nginx (gate) proxies here and filters the paths.
listener "tcp" {
  address         = "127.0.0.1:8200"
  cluster_address = "127.0.0.1:8201"
  tls_disable     = true

  # configure.py makes a root token for itself with the recovery key. nginx blocks
  # these paths, so only a cluster administrator can.
  disable_unauthed_generate_root_endpoints = false
}

storage "raft" {
  path    = "/openbao/data"
  node_id = "openbao-0"
}

# Unseals after a restart without a person. Protects backups of the volume, not
# against someone who controls the cluster.
seal "static" {
  current_key_id = "homelab-1"
  current_key    = "file:///openbao/unseal/unseal.key"
}

# Every request, with secrets hashed: `docker logs openbao`.
audit "file" "stdout" {
  options {
    file_path = "stdout"
  }
}
