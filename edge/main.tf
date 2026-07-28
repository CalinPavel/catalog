module "tgw" {
  source  = "terraform-aws-modules/transit-gateway/aws"
  name            = "tfw"
  description     = "My TGW shared with several other AWS accounts"
  # amazon_side_asn = 64532

  transit_gateway_cidr_blocks = ["10.99.0.0/16"]

  # When "true" there is no need for RAM resources if using multiple AWS accounts
  enable_auto_accept_shared_attachments = true

  # When "true", SG referencing support is enabled at the Transit Gateway level
  enable_sg_referencing_support = true

  # When "true", allows service discovery through IGMP
  enable_multicast_support = false

  # When "true", enforces encryption-in-transit for traffic between VPCs attached to a Transit Gateway
  enable_encryption_support = false

  vpc_attachments = {
    shared-vpc = {
      vpc_id                             = module.shared-vpc.vpc_id
      subnet_ids                         = module.shared-vpc.private_subnets
      security_group_referencing_support = true
      dns_support                        = true
      ipv6_support                       = false

      transit_gateway_default_route_table_association = false
      transit_gateway_default_route_table_propagation = false

      tgw_routes = [
        {
          destination_cidr_block = "10.2.0.0/16"
        },
        {
          blackhole              = true
          destination_cidr_block = "0.0.0.0/0"
        }
      ]
    },


    vpc-app = {
      vpc_id                             = data.aws_vpc.sls.id
      subnet_ids                         = data.aws_subnets.attach.ids
      security_group_referencing_support = true
      dns_support                        = true
      ipv6_support                       = false

      transit_gateway_default_route_table_association = false
      transit_gateway_default_route_table_propagation = false

      tgw_routes = [
        {
          destination_cidr_block = "10.1.0.0/16"
        }
      ]
    },
  }

  ram_allow_external_principals = true
  ram_principals                = [307990089504]

  timeouts = {
    create = "10m"
    update = "15m"
    delete = "15m"
  }

}

#resources




module "shared-vpc"{
  source = "terraform-aws-modules/vpc/aws"

  name = "shared-vpc"
  cidr = "10.2.0.0/16"

  azs             = ["eu-west-3a", "eu-west-3b", "eu-west-3c"]
  private_subnets = ["10.2.1.0/24", "10.2.2.0/24", "10.2.3.0/24"]
  public_subnets  = ["10.2.101.0/24", "10.2.102.0/24", "10.2.103.0/24"]

  enable_nat_gateway = true
  enable_vpn_gateway = true

  tags = {
    Terraform = "true"
    Environment = "dev"
  }
}





resource "aws_route" "shared_to_app" {
  count                  = length(module.shared-vpc.private_route_table_ids)
  route_table_id         = module.shared-vpc.private_route_table_ids[count.index]
  destination_cidr_block = "10.1.0.0/16"          
  transit_gateway_id     = module.tgw.ec2_transit_gateway_id

  depends_on = [module.tgw]                        
}


resource "aws_route" "app_to_shared" {
  for_each               = toset(data.aws_route_tables.app_private.ids)
  route_table_id         = each.value
  destination_cidr_block = "10.2.0.0/16"
  transit_gateway_id     = module.tgw.ec2_transit_gateway_id

  depends_on = [module.tgw]
}




#SG


resource "aws_security_group" "icmp_shared" {
  name_prefix = "tgw-icmp-shared-"
  description = "Allow ICMP from api-dev-vpc"
  vpc_id      = module.shared-vpc.vpc_id

  ingress {
    description = "ICMP from app VPC"
    from_port   = -1
    to_port     = -1
    protocol    = "icmp"
    cidr_blocks = ["10.1.0.0/16"]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "icmp_app" {
  name_prefix = "tgw-icmp-app-"
  description = "Allow ICMP from shared-vpc"
  vpc_id      = data.aws_vpc.sls.id

  ingress {
    description = "ICMP from shared VPC"
    from_port   = -1
    to_port     = -1
    protocol    = "icmp"
    cidr_blocks = ["10.2.0.0/16"]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}




data "aws_iam_policy_document" "ssm_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "ssm" {
  name_prefix        = "tgw-test-ssm-"
  assume_role_policy = data.aws_iam_policy_document.ssm_assume.json
}

resource "aws_iam_role_policy_attachment" "ssm_core" {
  role       = aws_iam_role.ssm.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_instance_profile" "ssm" {
  name_prefix = "tgw-test-ssm-"
  role        = aws_iam_role.ssm.name
}




resource "aws_instance" "test_shared" {
  ami                    = data.aws_ami.al2023.id
  instance_type          = "t3.micro"
  subnet_id              = module.shared-vpc.private_subnets[0]
  vpc_security_group_ids = [aws_security_group.icmp_shared.id]
  iam_instance_profile   = aws_iam_instance_profile.ssm.name

  tags = {
    Name        = "tgw-shared"
    Environment = "dev"
  }
}


resource "aws_instance" "test_app" {
  ami                    = data.aws_ami.al2023.id
  instance_type          = "t3.micro"
  subnet_id              = data.aws_subnets.attach.ids[0]
  vpc_security_group_ids = [aws_security_group.icmp_app.id]
  iam_instance_profile   = aws_iam_instance_profile.ssm.name

  tags = {
    Name        = "tgw-app"
    Environment = "dev"
  }
}