# SCR-21: Voice Call

## Meta Information

| Field | Value |
|-------|-------|
| Screen ID | SCR-21 |
| Group | E: Chat |
| Module | chat |
| Platform | Mobile (iOS/Android) |
| Auth Required | JWT RS256 |
| Backend Service | chat-svc, room-svc |
| Navigation From | SCR-18 (Chat, L3+) |
| Navigation To | SCR-18 (end call) |

## Architecture Context

```
Client ← WebRTC SDP → chat-svc (signaling)
   ↓                    ↓
   Audio             Server-side
   (client)          pitch shift (Mediasoup SFU)
```

## Wireframe

```
┌──────────────────────┐
│ Voice Call with John │
├──────────────────────┤
│                      │
│      John            │
│    (In Call)         │
│                      │
│  Duration: 05:32     │
├──────────────────────┤
│ [🔇 Mute] [🔊 Speaker] │
├──────────────────────┤
│    [End Call]        │
└──────────────────────┘
```

## Component Tree

```
VoiceCallScreen
├── Column
│   ├── Text(partner.nickname)
│   ├── Text("In Call")
│   ├── Text(callDuration)
│   ├── Row([MuteButton, SpeakerButton])
│   └── Button(EndCall)
```

## Data Models (TypeScript)

```typescript
class VoiceCallSession {
  final String callId;
  final String roomId;
  final String initiatorId;
  final String recipientId;
  final DateTime startedAt;
  final bool isMuted;
  final bool isSpeakerOn;

  VoiceCallSession({
    required this.callId,
    required this.roomId,
    required this.initiatorId,
    required this.recipientId,
    required this.startedAt,
    required this.isMuted,
    required this.isSpeakerOn,
  });
}
```

## State Management (Zustand + TanStack Query)

```typescript
final voiceCallProvider = Zustand store<VoiceCallNotifier, VoiceCallSession>((ref) {
  return VoiceCallNotifier(ref);
});

class VoiceCallNotifier extends StateNotifier<VoiceCallSession> {
  final Ref ref;
  late RTCPeerConnection _peerConnection;
  late MediaStream _localStream;

  VoiceCallNotifier(this.ref) : super(_initialState());

  Future<void> initializeCall() async {
    _localStream = await navigator.mediaDevices.getUserMedia({
      'audio': true,
      'video': false,
    });

    _peerConnection = await createPeerConnection(...);
    _peerConnection.addStream(_localStream);
  }

  void toggleMute() {
    state = VoiceCallSession(
      ...state,
      isMuted: !state.isMuted,
    );
    // Mute audio tracks
  }

  void toggleSpeaker() {
    state = VoiceCallSession(
      ...state,
      isSpeakerOn: !state.isSpeakerOn,
    );
  }

  Future<void> endCall() async {
    _peerConnection.close();
    _localStream.getTracks().forEach((track) => track.stop());
  }
}
```

## States Table

| State | Condition | Behavior |
|-------|-----------|----------|
| Connecting | Call initiated | Show "Connecting..." |
| Connected | Call active | Show timer, enable controls |
| Disconnected | Call ended | Show duration, return option |

## Business Rules

1. Chỉ khả dụng nếu level >= 3
2. Audio được xử lý qua Mediasoup SFU với pitch masking server-side
3. Client không thể bypass pitch masking (do server-side)
4. Call duration hiển thị real-time
5. Mute toggles audio tracks (client-side only for UX, server still receives masked pitch)

## Web Implementation Notes (Next.js 14)

**File Path:** `src/app/chat/voice_call/page.tsx`

**Packages:** simple-peer (WebRTC)

**Route:** `'/chat/:room_id/voice-call'`

---

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).