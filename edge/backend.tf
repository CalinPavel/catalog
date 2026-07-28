terraform {
  backend "s3" {
    bucket       = "order-app-edge-backend"
    key          = "dev/terraform.tfstate"
    region       = "eu-west-3"
    encrypt      = true
    use_lockfile = true
  }
}
