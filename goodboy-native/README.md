# GOOD BOY — нативное приложение

Кабинет `goodboy/app.html` упакован в Capacitor (`webDir: www`). Сайт Pages не открывается внутри приложения: `npm run sync` копирует кабинет в `www/`.

Сборка и публикация для владельца — в [GOODBOY.md](../GOODBOY.md) (раздел «Нативное приложение»).

## Локально

```bash
cd goodboy-native
npm ci
npm run sync
npx cap sync
```

Android debug APK:

```bash
cp native-config/google-services.json android/app/google-services.json
cd android && ./gradlew assembleDebug
```

APK: `android/app/build/outputs/apk/debug/app-debug.apk`.

## Push

Код слушает `@capacitor/push-notifications` (доставка, списание, изменение подписки — payload `title`/`body`, опционально `data.page`).

Пока ключей нет, в репозитории заглушка `native-config/google-services.json` (пакет `by.goodboy.app`). Сборка с ней проходит, пуши не доходят. Когда будет Firebase: заменить файл на настоящий `google-services.json` и положить `GoogleService-Info.plist` в `ios/App/App` (образец: `native-config/GoogleService-Info.plist.example`). APNs-ключ заводится в Apple Developer и загружается в Firebase.

## Секреты CI (когда появятся аккаунты)

| Секрет | Зачем |
|---|---|
| `APPLE_TEAM_ID` | команда Apple |
| `IOS_DISTRIBUTION_CERT_P12` | base64 сертификата распространения |
| `IOS_DISTRIBUTION_CERT_PASSWORD` | пароль .p12 |
| `IOS_PROVISIONING_PROFILE` | base64 профиля App Store |
| `ANDROID_KEYSTORE_BASE64` | keystore релиза |
| `ANDROID_KEYSTORE_PASSWORD` | пароль keystore |
| `ANDROID_KEY_ALIAS` | alias ключа |
| `ANDROID_KEY_PASSWORD` | пароль ключа |

Сейчас workflow `goodboy-android.yml` собирает debug APK без подписи. `goodboy-ios.yml` на `macos-latest` собирает архив с `CODE_SIGNING_ALLOWED=NO`.
