# Environnement de démonstration sur AWS : un seul serveur EC2 qui exécute le docker-compose du dépôt
# (PostgreSQL, API, site web) derrière Caddy, qui obtient automatiquement un certificat HTTPS.
# Pas de SSH : l'accès d'administration passe par SSM Session Manager.

data "aws_ssm_parameter" "al2023" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64"
}

data "aws_availability_zones" "available" {
  state = "available"
}

# ── Réseau ────────────────────────────────────────────────────────────────────

resource "aws_vpc" "demo" {
  #checkov:skip=CKV2_AWS_11:Flow logs non activés : un seul serveur de démonstration de quelques jours ; les accès HTTP sont journalisés par Caddy
  cidr_block           = "10.42.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags                 = { Name = "clinic-demo" }
}

# Le groupe de sécurité par défaut du VPC n'autorise rien.
resource "aws_default_security_group" "default" {
  vpc_id = aws_vpc.demo.id
}

resource "aws_internet_gateway" "demo" {
  vpc_id = aws_vpc.demo.id
}

resource "aws_subnet" "public" {
  vpc_id                  = aws_vpc.demo.id
  cidr_block              = "10.42.1.0/24"
  availability_zone       = data.aws_availability_zones.available.names[0]
  map_public_ip_on_launch = false
  tags                    = { Name = "clinic-demo-public" }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.demo.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.demo.id
  }
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

# ── Pare-feu : seulement le web entrant, seulement HTTP(S) sortant ──────────

resource "aws_security_group" "web" {
  #checkov:skip=CKV_AWS_260:Le port 80 doit rester ouvert pour le défi ACME de Let's Encrypt ; Caddy y répond uniquement par une redirection vers HTTPS
  name        = "clinic-demo-web"
  description = "HTTPS public, HTTP pour ACME et redirection, aucun SSH"
  vpc_id      = aws_vpc.demo.id

  ingress {
    description = "HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "HTTP : defi ACME et redirection vers HTTPS"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  # Le serveur doit joindre GitHub, Docker Hub, AWS (SSM) et Let's Encrypt, dont les adresses changent :
  # impossible de les figer. La sortie est donc limitée aux seuls ports 80 et 443.
  #trivy:ignore:AVD-AWS-0104
  egress {
    description = "HTTPS sortant : paquets, images Docker, depot Git, SSM, Lets Encrypt"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  #trivy:ignore:AVD-AWS-0104
  egress {
    description = "HTTP sortant : miroirs de paquets Amazon Linux"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

# ── Identité du serveur : SSM uniquement ─────────────────────────────────────

resource "aws_iam_role" "instance" {
  name = "clinic-demo-instance"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ec2.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.instance.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_instance_profile" "instance" {
  name = "clinic-demo-instance"
  role = aws_iam_role.instance.name
}

# ── Adresse fixe, donc nom d'hôte fixe (<ip>.sslip.io) pour le certificat ───

resource "aws_eip" "demo" {
  domain = "vpc"
  tags   = { Name = "clinic-demo" }
}

locals {
  site_host = "${replace(aws_eip.demo.public_ip, ".", "-")}.sslip.io"
}

# ── Serveur ──────────────────────────────────────────────────────────────────

resource "aws_instance" "demo" {
  ami                         = data.aws_ssm_parameter.al2023.value
  instance_type               = var.instance_type
  subnet_id                   = aws_subnet.public.id
  vpc_security_group_ids      = [aws_security_group.web.id]
  iam_instance_profile        = aws_iam_instance_profile.instance.name
  associate_public_ip_address = false
  monitoring                  = true
  ebs_optimized               = true

  # IMDSv2 obligatoire, et inaccessible depuis les conteneurs (une seule saut réseau).
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }

  root_block_device {
    volume_type = "gp3"
    volume_size = 20
    encrypted   = true
  }

  # Aucun secret ici : le script génère lui-même les mots de passe sur le serveur.
  user_data = templatefile("${path.module}/user_data.sh.tftpl", {
    git_ref   = var.git_ref
    site_host = local.site_host
  })
  user_data_replace_on_change = true

  tags = { Name = "clinic-demo" }
}

resource "aws_eip_association" "demo" {
  instance_id   = aws_instance.demo.id
  allocation_id = aws_eip.demo.id
}
