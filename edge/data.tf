data "aws_vpc" "sls" {
  tags = {
    Name = "api-dev-vpc"
  }
}

# Subnet-urile pe care le atașezi (de obicei cele private, unul per AZ)
data "aws_subnets" "attach" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.sls.id]
  }
  tags = { Name = "api-private" }
}



#routetables

data "aws_route_tables" "app_private" {
  vpc_id = data.aws_vpc.sls.id

  filter {
    name   = "tag:Name"          # ajustează la tag-ul real de pe route tables
    values = ["api-private-rt"]
  }
}


#img

data "aws_ami" "al2023" {
  most_recent = true
  owners      = ["amazon"]
  filter {
    name   = "name"
    values = ["al2023-ami-2023.*-x86_64"]
  }
  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

