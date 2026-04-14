package service

import (
	"bytes"
	"context"
	"fmt"
	"net/url"
	"time"

	"github.com/google/uuid"
	"github.com/minio/minio-go/v7"
)

type AvatarService struct {
	client   *minio.Client
	bucket   string
	endpoint string
}

func NewAvatarService(client *minio.Client, bucket, endpoint string) *AvatarService {
	return &AvatarService{client: client, bucket: bucket, endpoint: endpoint}
}

func (s *AvatarService) UploadAvatar(ctx context.Context, userID string, data []byte, contentType string) (string, error) {
	objectKey := fmt.Sprintf("avatars/%s/%s.jpg", userID, uuid.NewString())
	_, err := s.client.PutObject(ctx, s.bucket, objectKey, bytes.NewReader(data), int64(len(data)),
		minio.PutObjectOptions{ContentType: contentType})
	if err != nil {
		return "", fmt.Errorf("upload avatar: %w", err)
	}
	return objectKey, nil
}

func (s *AvatarService) GetPresignedURL(ctx context.Context, objectKey string) (string, error) {
	if objectKey == "" {
		return "", nil
	}
	u, err := s.client.PresignedGetObject(ctx, s.bucket, objectKey, 24*time.Hour, url.Values{})
	if err != nil {
		return "", fmt.Errorf("presign avatar URL: %w", err)
	}
	return u.String(), nil
}
