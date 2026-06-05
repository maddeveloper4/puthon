#!/bin/sh
echo "Initializing LocalStack services..."

# Create S3 Bucket
awslocal s3 mb s3://csv-bucket

# Apply CORS configuration to the bucket to allow frontend direct PUT uploads
awslocal s3api put-bucket-cors --bucket csv-bucket --cors-configuration '{
  "CORSRules": [
    {
      "AllowedHeaders": ["*"],
      "AllowedMethods": ["GET", "PUT", "POST", "DELETE", "HEAD"],
      "AllowedOrigins": ["*"],
      "ExposeHeaders": ["ETag"]
    }
  ]
}'

# Create SQS Queue
awslocal sqs create-queue --queue-name csv-jobs

echo "LocalStack initialization completed."
