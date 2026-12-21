terraform {
  required_version = ">= 1.6"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = ">= 5.80, < 7.0"
    }
    random = {
      source  = "hashicorp/random"
      version = ">= 3.6"
    }
  }
}

provider "aws" {
  region = var.aws_region
  # An empty value uses AWS environment credentials, avoiding changes to another
  # account's local AWS CLI profile.
  profile = var.aws_profile == "" ? null : var.aws_profile

  default_tags {
    tags = {
      Project   = var.project_name
      ManagedBy = "terraform"
    }
  }
}

# Budgets live in the billing control plane, which is global; the main provider works for it.
