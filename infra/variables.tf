variable "project_name" {
  description = "Short name used for resource names and tags."
  type        = string
  default     = "krithisha-birthday"
}

variable "aws_region" {
  description = "Region for the S3 bucket. Mumbai is closest to Chennai."
  type        = string
  default     = "ap-south-1"
}

variable "aws_profile" {
  description = "AWS CLI profile on this laptop (see: aws configure list-profiles)."
  type        = string
  default     = "default"
}

variable "price_class" {
  description = "CloudFront edge coverage. PriceClass_All serves India from Chennai/Mumbai/Hyderabad edges."
  type        = string
  default     = "PriceClass_All"
}

variable "budget_email" {
  description = "Email for a monthly cost alert. Leave empty to skip the budget."
  type        = string
  default     = ""
}

variable "budget_limit_usd" {
  description = "Monthly budget in USD for the alert."
  type        = number
  default     = 5
}

variable "domain_aliases" {
  description = "Optional custom domain(s), e.g. [\"krithisha.example.com\"]. Needs acm_certificate_arn."
  type        = list(string)
  default     = []
}

variable "acm_certificate_arn" {
  description = "Optional ACM certificate ARN in us-east-1 covering domain_aliases."
  type        = string
  default     = ""
}
