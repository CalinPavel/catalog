variable "aws_region" {
  description = "Region"
  type        = string
  default     = "eu-west-3"
}

variable "project_name" {
  description = "Project name"
  type        = string

}

variable "environment" {
  description = "env"
  type = string
}

variable "instance_type" {
  description = "Instance type"
  type        = string
  default     = "t3.micro"
}

variable "cidr_block" {
  description = "CIDR Block"
  type        = string
  default     = "10.0.0.0/16"
}

variable "nodes" {
  description = "nodes"
  type = list(string)
  default = ["A","B","C"]
}

variable "private_subnets" {
  description = "subneturi nebune"
  type = list(string)
  default = ["10.0.1.0/24", "10.0.2.0/24"]
}


