# 구름섬 목장 (Cloud Isle Ranch)

하늘에 뜬 섬을 넓히고, 동물을 길들이고, 품종을 개량하는 **1인칭 복셀 목장 게임**입니다.
웹(three.js)으로 만들고 Capacitor로 안드로이드 앱에 담습니다.

> 현재 버전: **0.1 프로토타입**. "번식하고 키우는 게 재밌나?"를 확인하기 위한 버전입니다.

## 게임 내용

- **섬 개척**: 블록을 캐고 쌓아 다리를 놓고 주변 섬으로 건너갑니다.
  - 고향섬(내 목장) · 초원섬(동쪽, 야생 양·클로버) · 숲섬(북쪽, 야생 소·야생 당근) · 바위섬(남서쪽, 야생 닭)
- **농사**: 괭이로 갈고 → 씨앗 심고 → 물 주기. 젖은 밭에서만 자라고 하루가 지나면 마릅니다. 작물은 밀·당근·클로버.
- **길들이기**: 닭은 밀 씨앗, 양은 클로버, 소는 당근. 먹이를 들고 있으면 동물이 따라옵니다.
- **번식과 유전**
  - 색·무늬는 유전자 두 개(우성/열성). 겉으로 안 보이는 **숨은 유전자**가 있습니다.
  - 크기·생산량·온순함은 부모 평균 근처에서 조금씩 달라집니다.
  - 돌연변이로 **황금**(닭·양·소)과 **무지개**(양) 품종이 생깁니다. 클로버를 먹이고 번식시키면 돌연변이가 잘 생깁니다.
  - 당근을 먹이면 몸집이, 밀을 먹이면 생산량이 커지는 쪽으로 치우칩니다.
- **생산과 판매**: 달걀·양털·우유를 출하 상자에서 팝니다. 희귀한 색일수록 비쌉니다.
- **목표 14단계**와 **도감**이 진행을 이끌어 줍니다.

## 조작

| | 휴대폰 | PC |
|---|---|---|
| 이동 | 왼쪽 아래를 끌기 | WASD |
| 둘러보기 | 오른쪽을 끌기 | 마우스 |
| 쓰기·놓기·먹이 주기 | 짧게 탭 | 오른쪽 클릭 |
| 캐기 | 길게 누르기 | 왼쪽 클릭 누르고 있기 |
| 점프 / 웅크리기 | ▲ / 웅크리기 버튼 | 스페이스 / Shift |
| 가방 · 도감 · 메뉴 | 오른쪽 위 버튼 | E · G · Esc |

웅크리고 있으면 가장자리에서 떨어지지 않아 다리를 놓기 쉽습니다.

## 실행하기 (개발)

```bash
cd farm
npm install
npm start        # http://localhost:8095
npm test         # 유전·물리·길찾기·저장 테스트
```

## 안드로이드 앱 (APK / AAB)

`farm/` 이 바뀐 채로 GitHub에 올리면 **GitHub Actions**가 자동으로 빌드합니다.

1. 저장소의 **Actions** 탭 → "Build Cloud Isle Ranch (Android)" → 최근 실행을 엽니다.
2. 아래 **Artifacts**의 `cloud-isle-ranch-debug-apk` 를 받아 압축을 풀고, APK를 휴대폰에 설치합니다
   (설정에서 "출처를 알 수 없는 앱 설치"를 허용해야 합니다).

### 플레이스토어용 AAB 만들기

플레이스토어에는 APK가 아니라 **서명된 AAB**를 올립니다. 서명 키를 한 번 만들어 GitHub Secrets에 넣으면 CI가 AAB도 만듭니다.

```bash
keytool -genkeypair -v -keystore release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias cloudisle
base64 -w0 release.jks > release.jks.b64
```

저장소 Settings → Secrets and variables → Actions 에 다음 4개를 넣습니다.

| 이름 | 값 |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | `release.jks.b64` 파일 내용 |
| `ANDROID_KEYSTORE_PASSWORD` | 키 저장소 비밀번호 |
| `ANDROID_KEY_ALIAS` | `cloudisle` |
| `ANDROID_KEY_PASSWORD` | 키 비밀번호 |

> ⚠️ `release.jks` 와 비밀번호는 저장소에 올리지 말고 안전한 곳에 따로 보관하세요. 잃어버리면 업데이트가 매우 번거로워집니다.
> ⚠️ 앱 ID `com.cloudisle.ranch` 는 플레이스토어에 처음 올린 뒤에는 바꿀 수 없습니다. 바꾸려면 첫 업로드 전에 `capacitor.config.json` 과 `android/app/build.gradle` 을 고치세요.

직접 빌드하려면 Node 24 이상, JDK 21, Android SDK가 필요합니다: `npm run android` 후 `cd android && ./gradlew assembleDebug`.

## 폴더 구조

```
index.html        화면 레이아웃과 스타일 (HUD, 창)
src/config.js     밸런스 값 (작물 성장 시간, 번식 대기, 가격, 상점 등)
src/blocks.js     블록 정의        src/items.js     아이템·가방
src/world.js      복셀 세계·작물·저장  src/terrain.js   하늘섬 생성
src/mesher.js     청크 메시(면 가림·그늘)  src/atlas.js   픽셀 텍스처·아이콘을 코드로 그림
src/physics.js    충돌·웅크리기·길찾기(A*)  src/player.js  1인칭 플레이어
src/genetics.js   유전(우성/열성, 수치 유전, 돌연변이)
src/animals.js    동물 행동·길들이기·번식·생산  src/models.js  동물 블록 모델
src/game.js       게임 본체          src/ui.js        HUD·가방·상점·도감
android/          Capacitor 안드로이드 프로젝트 (MainActivity: 가로 고정·전체 화면·뒤로 가기)
tools/            개발 서버, 빌드, 아이콘 생성
```

## 다음 단계

1. **프로토타입 검증 (현재)**: 실제 휴대폰에서 성능·조작감, 번식의 재미
2. 계절과 날씨(비가 오면 밭이 젖음), 동물 종류 추가(돼지·토끼·오리), 품평회, 집·장식 블록
3. 저장을 앱 저장소로 옮기기, 튜토리얼, 소리 강화
4. 출시: 스토어 등록 정보, 개인정보처리방침, 비공개 테스트(테스터 12명 × 14일)
