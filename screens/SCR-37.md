# SCR-37: App Lock Settings

## Meta

| Property | Value |
|----------|-------|
| Screen ID | SCR-37 |
| Group | Module H: Settings |
| Module | Module H: Settings |
| Platform | Web (Next.js 14, Responsive) |
| Auth Scheme | JWT RS256 |
| Backend Service | profile-svc |
| Navigate From | SCR-33 |
| Navigate To | SCR-33 (back) |

## Architecture Context

**Local Storage**: httpOnly cookie (biometric keys, PIN hashes)
**Biometric API**: WebAuthn / Credential Management API (passkeys, biometric)
**No Backend API**: All processing client-side
**Security**: AES-256-GCM encryption for PIN storage
**Lock Trigger**: On app background → foreground transition

## Wireframe

```
┌─────────────────────────────┐
│  App Lock Settings          │
│  ← Back                     │
├─────────────────────────────┤
│                             │
│  🔐 Biometric Lock          │
│  (Face ID / Fingerprint)    │
│  [Toggle] OFF               │
│  [Enable Biometric]     >   │
│                             │
│  🔢 PIN Lock                │
│  [Toggle] OFF               │
│  [Set PIN Code]         >   │
│                             │
│  ⏱️  Lock Timeout            │
│  Immediate (no delay)       │
│  [Change Timeout]       >   │
│                             │
│  📋 Lock Duration           │
│  App locks after: 30 sec    │
│  of background              │
│                             │
│  [Disable All Locks]        │
├─────────────────────────────┤
│  ← Home  Notif  Profile →   │
└─────────────────────────────┘
```

## Component Tree (React)

```
AppLockScreen
├── Scaffold
│   ├── AppBar ("App Lock Settings")
│   ├── SingleChildScrollView
│   │   └── Column
│   │       ├── SwitchListTile (Biometric)
│   │       ├── ListTile (Enable Biometric)
│   │       ├── Divider
│   │       ├── SwitchListTile (PIN)
│   │       ├── ListTile (Set PIN)
│   │       ├── Divider
│   │       ├── ListTile (Lock Timeout)
│   │       ├── ListTile (Lock Duration)
│   │       ├── Divider
│   │       └── ElevatedButton (Disable All)
│   └── BottomNav component (md:hidden)
```

## Data Models (TypeScript)

```typescript
// app_lock_config.ts
class AppLockConfig {
  final bool biometricEnabled;
  final bool pinEnabled;
  final String? pinHash; // SHA256 hash, never store plain PIN
  final int lockTimeoutSeconds;
  final int lockDurationAfterBackground;

  const AppLockConfig({
    required this.biometricEnabled,
    required this.pinEnabled,
    this.pinHash,
    required this.lockTimeoutSeconds,
    required this.lockDurationAfterBackground,
  });

  factory AppLockConfig.fromJson(Map<String, dynamic> json) {
    return AppLockConfig(
      biometricEnabled: json['biometric_enabled'] ?? false,
      pinEnabled: json['pin_enabled'] ?? false,
      pinHash: json['pin_hash'],
      lockTimeoutSeconds: json['lock_timeout_seconds'] ?? 0,
      lockDurationAfterBackground: json['lock_duration_after_background'] ?? 30,
    );
  }

  Map<String, dynamic> toJson() => {
    'biometric_enabled': biometricEnabled,
    'pin_enabled': pinEnabled,
    'pin_hash': pinHash,
    'lock_timeout_seconds': lockTimeoutSeconds,
    'lock_duration_after_background': lockDurationAfterBackground,
  };
}
```

## State Management (TanStack Query / Zustand)

```typescript
// app_lock.store.ts
final appLockConfigProvider = Zustand store<
    AppLockConfigNotifier,
    AsyncValue<AppLockConfig>>((ref) {
  final repository = queryClient.getQueryData / useStore(appLockRepositoryProvider);
  return AppLockConfigNotifier(repository);
});

class AppLockConfigNotifier extends StateNotifier<AsyncValue<AppLockConfig>> {
  final AppLockRepository _repository;

  AppLockConfigNotifier(this._repository) : super(const AsyncValue.loading()) {
    loadConfig();
  }

  Future<void> loadConfig() async {
    try {
      final config = await _repository.loadConfig();
      state = AsyncValue.data(config);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  Future<void> enableBiometric() async {
    try {
      final config = state.asData!.value;
      final isAvailable = await _repository.isBiometricAvailable();
      if (!isAvailable) {
        throw Exception("Biometric not available on this device");
      }
      final newConfig = config.copyWith(biometricEnabled: true);
      await _repository.saveConfig(newConfig);
      state = AsyncValue.data(newConfig);
    } catch (e) {
      rethrow;
    }
  }

  Future<void> setPIN(String pin) async {
    try {
      // Hash PIN using SHA256
      final pinHash = sha256.convert(utf8.encode(pin)).toString();
      final config = state.asData!.value;
      final newConfig = config.copyWith(
        pinEnabled: true,
        pinHash: pinHash,
      );
      await _repository.saveConfig(newConfig);
      state = AsyncValue.data(newConfig);
    } catch (e) {
      rethrow;
    }
  }

  Future<void> disableAllLocks() async {
    try {
      final config = const AppLockConfig(
        biometricEnabled: false,
        pinEnabled: false,
        lockTimeoutSeconds: 0,
        lockDurationAfterBackground: 30,
      );
      await _repository.saveConfig(config);
      state = AsyncValue.data(config);
    } catch (e) {
      rethrow;
    }
  }
}
```

## States Table

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Loading | Init | Load config from httpOnly cookie | Skeleton loaders |
| Loaded | Success | Display toggles & settings | All UI visible |
| Enabling | User enables | Biometric check + save | Toggle loading |
| Enabled | Success | Lock active on background | Toast "Enabled" |
| Setting PIN | User enters PIN | Hash + validate + save | PIN dialog |
| Error | Failure | Show error message | Retry option |

## Actions & Events Table

| Action | Trigger | Operation | Response | Navigation |
|--------|---------|-----------|----------|------------|
| Enable Biometric | User toggles | Check available → Save config | Config updated | - |
| Set PIN | User taps | Show PIN dialog → Hash → Save | Config updated | - |
| Disable All | User taps + confirm | Clear config | Config updated | - |
| Change Timeout | User taps | Show picker → Save | Config updated | - |

## API Endpoints Table

| Method | Endpoint | Storage | Request | Response | Notes |
|--------|----------|---------|---------|----------|-------|
| - | httpOnly cookie | local | Config object | Config object | All client-side |

## API Request/Response Examples

```json
// Local storage (httpOnly cookie key: "app_lock_config")
{
  "biometric_enabled": true,
  "pin_enabled": false,
  "pin_hash": null,
  "lock_timeout_seconds": 0,
  "lock_duration_after_background": 30
}
```

## Database Tables

| Table | Storage | Fields Used | Purpose |
|-------|---------|-------------|---------|
| httpOnly cookie | Local Device | app_lock_config | Client-side lock settings |

## DB Query Patterns

```
// No server-side DB queries
// All logic is client-side using httpOnly cookie
```

## Business Rules (Vietnamese)

- Biometric lock yêu cầu thiết bị hỗ trợ Face ID hoặc Fingerprint
- PIN: tối thiểu 4 chữ số, tối đa 6 chữ số, lưu hash SHA256 (không lưu plaintext)
- Lock trigger: khi app vào background → foreground (sau lock_duration_after_background)
- Không thể lock ngay lập tức (lockTimeoutSeconds = 0) nếu chỉ PIN (để user thoát gracefully)
- Biometric + PIN: user chọn phương thức nào trước
- Nếu biometric fail 3 lần → fallback to PIN
- Disable all locks: xóa httpOnly cookie key

## Error Handling

| Error | Condition | Message | Action |
|--------|-----------|---------|--------|
| Biometric Not Available | Device doesn't support | "Biometric not available" | Show PIN only |
| Invalid PIN | Failed auth | "PIN incorrect" | Retry (3 attempts) |
| Auth Failed | Biometric fail | "Authentication failed" | Fallback to PIN |
| Storage Error | httpOnly cookie fail | "Failed to save settings" | Retry |

## Navigation Guards

- Require auth token (not enforced for lock config, just UI)
- Lock screen shown before any navigation (if enabled)
- Back button → SCR-33

## Web Implementation Notes (Next.js 14)

- Use local_auth package for biometric authentication
- Implement PIN entry dialog with numeric keypad UI
- Hash PIN using crypto package (SHA256)
- Store config in httpOnly cookie (encrypted by OS)
- Implement app lifecycle listener (AppLifecycleListener) to trigger lock
- On lock screen: show timeout countdown
- Add haptic feedback for PIN entry
- Test with both Face ID and Fingerprint emulators
- Fallback to PIN if biometric fails 3 times (increment counter)

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).