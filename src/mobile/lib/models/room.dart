class FriendRequest {
  final String requestId;
  final String fromUserId;
  final String fromNickname;
  final String? fromAvatarUrl;
  final String toUserId;
  final String status; // pending / accepted / declined
  final String createdAt;
  final String? message;

  const FriendRequest({
    required this.requestId,
    required this.fromUserId,
    required this.fromNickname,
    this.fromAvatarUrl,
    required this.toUserId,
    required this.status,
    required this.createdAt,
    this.message,
  });

  factory FriendRequest.fromJson(Map<String, dynamic> json) {
    return FriendRequest(
      requestId: json['request_id'] as String,
      fromUserId: json['from_user_id'] as String,
      fromNickname: json['from_nickname'] as String,
      fromAvatarUrl: json['from_avatar_url'] as String?,
      toUserId: json['to_user_id'] as String,
      status: (json['status'] as String?) ?? 'pending',
      createdAt: json['created_at'] as String,
      message: json['message'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'request_id': requestId,
      'from_user_id': fromUserId,
      'from_nickname': fromNickname,
      if (fromAvatarUrl != null) 'from_avatar_url': fromAvatarUrl,
      'to_user_id': toUserId,
      'status': status,
      'created_at': createdAt,
      if (message != null) 'message': message,
    };
  }
}

class FriendRoom {
  final String roomId;
  final String friendUserId;
  final String friendNickname;
  final String? friendAvatarUrl;
  final bool isActive;
  final bool isFriendOnline;
  final int unreadCount;
  final Message? lastMessage;
  final String createdAt;
  final String? expiresAt;

  const FriendRoom({
    required this.roomId,
    required this.friendUserId,
    required this.friendNickname,
    this.friendAvatarUrl,
    required this.isActive,
    required this.isFriendOnline,
    required this.unreadCount,
    this.lastMessage,
    required this.createdAt,
    this.expiresAt,
  });

  factory FriendRoom.fromJson(Map<String, dynamic> json) {
    final lastMsgJson = json['last_message'] as Map<String, dynamic>?;
    return FriendRoom(
      roomId: json['room_id'] as String,
      friendUserId: json['friend_user_id'] as String,
      friendNickname: json['friend_nickname'] as String,
      friendAvatarUrl: json['friend_avatar_url'] as String?,
      isActive: (json['is_active'] as bool?) ?? true,
      isFriendOnline: (json['is_friend_online'] as bool?) ?? false,
      unreadCount: (json['unread_count'] as num?)?.toInt() ?? 0,
      lastMessage:
          lastMsgJson != null ? Message.fromJson(lastMsgJson) : null,
      createdAt: json['created_at'] as String,
      expiresAt: json['expires_at'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'room_id': roomId,
      'friend_user_id': friendUserId,
      'friend_nickname': friendNickname,
      if (friendAvatarUrl != null) 'friend_avatar_url': friendAvatarUrl,
      'is_active': isActive,
      'is_friend_online': isFriendOnline,
      'unread_count': unreadCount,
      if (lastMessage != null) 'last_message': lastMessage!.toJson(),
      'created_at': createdAt,
      if (expiresAt != null) 'expires_at': expiresAt,
    };
  }
}

enum MessageType { text, image, system }

class Message {
  final String messageId;
  final String roomId;
  final String senderId;
  final String content;
  final MessageType type;
  final String sentAt;
  final bool isRead;
  final String? mediaUrl;

  const Message({
    required this.messageId,
    required this.roomId,
    required this.senderId,
    required this.content,
    required this.type,
    required this.sentAt,
    required this.isRead,
    this.mediaUrl,
  });

  factory Message.fromJson(Map<String, dynamic> json) {
    final typeStr = (json['type'] as String?) ?? 'text';
    return Message(
      messageId: json['message_id'] as String,
      roomId: (json['room_id'] as String?) ?? '',
      senderId: json['sender_id'] as String,
      content: json['content'] as String,
      type: _parseType(typeStr),
      sentAt: json['sent_at'] as String,
      isRead: (json['is_read'] as bool?) ?? false,
      mediaUrl: json['media_url'] as String?,
    );
  }

  static MessageType _parseType(String s) {
    switch (s) {
      case 'image':
        return MessageType.image;
      case 'system':
        return MessageType.system;
      default:
        return MessageType.text;
    }
  }

  Map<String, dynamic> toJson() {
    return {
      'message_id': messageId,
      'room_id': roomId,
      'sender_id': senderId,
      'content': content,
      'type': type.name,
      'sent_at': sentAt,
      'is_read': isRead,
      if (mediaUrl != null) 'media_url': mediaUrl,
    };
  }
}

class SendMessageRequest {
  final String content;
  final String type;
  final String? mediaUrl;

  const SendMessageRequest({
    required this.content,
    this.type = 'text',
    this.mediaUrl,
  });

  Map<String, dynamic> toJson() {
    return {
      'content': content,
      'type': type,
      if (mediaUrl != null) 'media_url': mediaUrl,
    };
  }
}
