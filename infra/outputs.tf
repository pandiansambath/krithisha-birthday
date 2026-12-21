output "bucket_name" {
  description = "Private bucket the deploy script uploads to."
  value       = aws_s3_bucket.site.bucket
}

output "distribution_id" {
  description = "CloudFront distribution to invalidate after each deploy."
  value       = aws_cloudfront_distribution.site.id
}

output "site_url" {
  description = "The link to send her."
  value       = length(var.domain_aliases) > 0 && var.acm_certificate_arn != "" ? "https://${var.domain_aliases[0]}" : "https://${aws_cloudfront_distribution.site.domain_name}"
}

output "aws_profile" {
  value = var.aws_profile
}

output "aws_region" {
  value = var.aws_region
}
