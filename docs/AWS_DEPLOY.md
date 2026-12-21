# AWS: infrastructure and deploy (from this laptop)

## What gets built

```
her phone ──https──▶ CloudFront (global edge, free TLS, no-index headers)
                          │  Origin Access Control (signed requests)
                          ▼
                     S3 bucket (private, encrypted, Block Public Access on)
                          ▲
this laptop ── aws s3 sync (scripts/deploy.sh) ──┘
```

- **S3** holds the built site (`dist/`). It is private; only this CloudFront distribution can read it.
- **CloudFront** serves it over **https** (the cake's microphone needs https), compresses it, caches it at
  edges in Chennai/Mumbai/Hyderabad, and adds `X-Robots-Tag: noindex` so search engines skip it.
- Optional **AWS Budget** emails Ravi if the month's bill passes a limit (default $5).
- Terraform state is **local** (`infra/terraform.tfstate`). Back it up; never commit it.

For a birthday site the usage is tiny; it should stay inside or very close to AWS's free usage. The budget alert
is the safety net.

## 1. Sign in to AWS

```bash
aws configure list-profiles      # which profiles exist on this laptop
aws sts get-caller-identity      # must print Ravi's account id
```

If nothing works yet: `aws configure` (access key of an IAM user in Ravi's personal account) or
`aws configure sso`. Use that profile name in `infra/terraform.tfvars`.

## 2. Create the infrastructure

```bash
cd infra
cp terraform.tfvars.example terraform.tfvars    # set aws_profile, and budget_email if wanted
terraform init
terraform plan -out tfplan                      # show Ravi this plan
terraform apply tfplan                          # after he says yes
terraform output                                # bucket_name, distribution_id, site_url
cd ..
```

The first apply takes 5–15 minutes (CloudFront rolls out worldwide). Copy `infra/terraform.tfstate` to a safe place.

## 3. Deploy

```bash
./scripts/deploy.sh                              # macOS / Linux / WSL / Git Bash
powershell -ExecutionPolicy Bypass -File .\scripts\deploy.ps1   # Windows PowerShell
```

The script:
1. checks the tools, the AWS sign-in and that the media folders are present,
2. builds with `SITE_URL` = the CloudFront URL (`npm run build:check`),
3. uploads hashed code (`/assets`, cached a year), then media with correct content types (cached a week),
   then `index.html` last with `no-cache`,
4. deletes files that are no longer in the build,
5. invalidates CloudFront (`/*`) and prints the URL.

Run it again after any change. Nothing deploys from GitHub.

## 4. Verify on the live URL

- `https://<site_url>/` shows the countdown with the lamps and the developing photo.
- `https://<site_url>/?preview` walks the whole story on a phone.
- `/?preview&scene=wish`: tap **Blow into the mic**, allow the mic, blow. All candles go out. Talking or music
  should not blow them out. **Hold to blow** works too.
- `/?preview&scene=finale`: Gira Gira plays on the name reveal; after the lanterns, **Watch your birthday film**
  plays the film and **Save the film** downloads it.
- WhatsApp the link to yourself: the preview image shows.
- Response headers include `x-robots-tag: noindex, nofollow`:
  `curl -sI https://<site_url>/ | grep -i robots`

## Troubleshooting

| Symptom | Fix |
|---|---|
| `AccessDenied` XML right after the first apply | CloudFront is still deploying: `aws cloudfront get-distribution --id <id> --query Distribution.Status` until `Deployed`. |
| Old version still showing | Wait 1–2 min for the invalidation; hard-refresh. `index.html` is `no-cache`, so a reload gets the new build. |
| Film won't play / downloads as a file | `aws s3api head-object --bucket <b> --key film/birthday-film-web.mp4` must show `video/mp4`. Re-run the deploy script. |
| Mic button missing or denied | Only works on https (the CloudFront URL). On iPhone: Settings → Safari → Microphone → Ask. Hold to blow always works. |
| `terraform` asks for credentials | Set `aws_profile` in `infra/terraform.tfvars` to the profile that `aws sts get-caller-identity --profile <p>` accepts. |

## Custom domain (optional)

Request an ACM certificate in **us-east-1** for the domain, validate it with DNS, then set `domain_aliases` and
`acm_certificate_arn` in `terraform.tfvars`, `terraform apply`, and point a CNAME at the CloudFront domain.

## Remove everything (after the birthday, only if Ravi asks)

```bash
terraform -chdir=infra destroy
```

---

## Appendix: EC2 instead (only if Ravi explicitly wants a server)

S3 + CloudFront is the recommended setup: no server to patch, https included, faster in India, cheaper.
If Ravi still wants EC2, build it as `infra-ec2/` (separate state) with this design, and keep deploys on the
laptop through the AWS CLI:

- **Instance:** `t4g.micro`, Amazon Linux 2023 (arm64), Elastic IP, gp3 8 GB, IMDSv2 required.
- **Security group:** inbound 80 and 443 only. No SSH; use **SSM Session Manager**
  (`AmazonSSMManagedInstanceCore` on the instance role).
- **user_data:** install nginx and certbot; serve `/usr/share/nginx/html`; get a Let's Encrypt certificate for
  `<elastic-ip-with-dashes>.sslip.io` (free hostname that resolves to the IP; https is required for the mic);
  add the same headers as CloudFront (`X-Robots-Tag`, `Permissions-Policy: microphone=(self)`), gzip, and
  `Cache-Control` like the deploy script.
- **Deploy (laptop, AWS CLI only):** `aws s3 sync dist s3://<private-artifacts-bucket>/site --delete`, then
  `aws ssm send-command --document-name AWS-RunShellScript --targets Key=InstanceIds,Values=<id>
  --parameters commands="aws s3 sync s3://<bucket>/site /usr/share/nginx/html --delete"`.
  The instance role gets read access to that bucket only.
- **Renewal:** certbot's systemd timer renews the certificate automatically.
