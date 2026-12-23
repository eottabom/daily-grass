# 🌱 Daily Grass

네이버 블로그에 쌓이는 일상 기록을 GitHub 잔디처럼 한눈에 보여주는 위젯 생성기입니다.

블로그에 글을 올린 날짜뿐 아니라, 실제로 여행을 다녀온 날이나 맛집에 방문한 날을 따로 기록해서 차분한 파스텔톤 색으로 채워줍니다. 서버나 데이터베이스를 따로 두지 않고 GitHub Pages와 GitHub Actions만으로 무료로 운영할 수 있어요.

## 위젯 미리보기

### 최근 12주 기본형 (170px)
![일상 수집 기록 12주 위젯](./docs/widget.png)

### 1년(52주) 2단 가로형 (스크롤 없이 1년 전체)
![일상 수집 기록 1년 2단 위젯](./docs/widget-2row.png)

### 1년(52주) 가로 스크롤형 (좌우로 넘겨보기)
![일상 수집 기록 52주 가로 위젯](./docs/widget-scroll.png)

---

## 어떻게 자동으로 바뀌나요?

1. 네이버 블로그는 누구나 공개 RSS 주소(`https://rss.blog.naver.com/블로그ID.xml`)를 가지고 있어요.
2. GitHub Actions가 매일 새벽(00:15 KST)에 자동으로 RSS를 읽어 새 글만 `data/records.json`에 쌓고, 위젯 이미지를 다시 그려줍니다.
3. 블로그에 위젯 코드를 한 번만 등록해 두면, 매일 이미지가 알아서 최신 잔디로 바뀝니다.

---

## 내 블로그에도 5분 만에 따라 쓰기

### 1. 저장소 복제(Fork)하기
1. 오른쪽 위 **Fork** 버튼을 눌러 본인 GitHub 계정으로 저장소를 복제해 주세요.
2. 복제한 저장소에 `data/records.json` 파일이 들어 있다면 비우거나 삭제한 뒤 시작하면 됩니다.

### 2. 내 블로그 정보 입력하기 (`config/default.config.json`)
`config/default.config.json` 파일에서 아래 4가지만 본인 정보로 바꿔주세요.

- `blogId`: 본인 네이버 블로그 ID
- `blogUrl`: `https://blog.naver.com/본인ID`
- `title`: 위젯 맨 위에 표시할 제목 (예: `일상 수집 기록`)
- `pagesBaseUrl`: `https://본인GitHub아이디.github.io/daily-grass`

카테고리 이름과 색상은 `activityTypes`에서 자유롭게 추가하거나 뺄 수 있어요. 같은 날 여러 활동이 겹치면 `order` 숫자가 작은 색상이 대표로 표시됩니다.

> **날짜 인식 팁**
> 네이버 RSS는 글 앞부분(약 500자)만 제공합니다. 글 상단에 `방문일: 2026년 12월 15일` 또는 `여행일: 2026년 12월 13일 ~ 12월 15일`처럼 적어두면 날짜를 깔끔하게 읽어옵니다.

### 3. GitHub Pages 켜기
1. 본인 저장소의 **Settings** 메뉴에서 **Pages**로 들어가 주세요.
2. **Build and deployment**의 **Source**를 `Deploy from a branch`로 고릅니다.
3. **Branch**를 `main`과 `/docs`로 맞춘 뒤 **Save**를 누르면 끝입니다.

### 4. 첫 위젯 만들기
1. 저장소 상단 **Actions** 탭에서 **Update Daily Grass Widget**을 눌러 **Run workflow**를 실행해 주세요.
2. 실행이 끝나면 `https://본인GitHub아이디.github.io/daily-grass/`에서 내 블로그 잔디 미리보기와 퍼가기 코드를 바로 볼 수 있습니다.

### 5. 네이버 블로그에 위젯 등록하기
네이버 블로그 **관리 > 꾸미기 설정 > 레이아웃 및 위젯 설정 > 위젯 직접등록**에서 원하는 위젯 코드를 복사해 붙여넣어 주세요.

- **완전 자동 네모칸 클릭 이동** (추천): `docs/embed-auto.html` 파일의 코드를 딱 한 번만 복사해 붙여넣으면 됩니다. 최근 날짜 칸들이 고정 슬롯(`d/0.html` 등)으로 연결되어 있어서, 매일 새 글이 올라와도 위젯 코드를 다시 수정할 필요 없이 해당 날짜 글로 자동 이동합니다.
- **단순 이미지 링크 (대시보드 연결)**: 위젯 전체를 클릭했을 때 GitHub Pages의 1년 전체 잔디 페이지로 이동하게 하려면 아래 코드를 사용해 주세요. (`본인GitHub아이디`만 본인 아이디로 교체)
```html
<a href="https://본인GitHub아이디.github.io/daily-grass/" target="_blank" rel="noopener" title="일상 수집 기록 전체 보기"><img src="https://본인GitHub아이디.github.io/daily-grass/widget.png" width="170" height="201" alt="일상 수집 기록" style="border:0;display:block"></a>
```

---

## 알아두면 좋은 점

- **과거 기록 수동 보정**: RSS에 없는 예전 기록을 채우거나 잘못 들어간 날짜를 빼고 싶을 때는 `config/overrides.example.json`을 참고해 `config/overrides.json`을 만들면 됩니다.
- **선택적 애드센스 연동**: GitHub Pages 대시보드에 본인 구글 애드센스를 붙이고 싶다면 저장소 **Settings > Secrets and variables > Actions > Variables**에 `ADSENSE_CLIENT_ID`(`ca-pub-...`)를 추가하면 됩니다. 변수가 비어 있으면 광고 스크립트 없이 깔끔하게 생성됩니다.
- **개인정보 보호**: `data/records.json`에는 글 링크, 공개 제목, 발행일, 추출된 활동 날짜만 남깁니다. 글 본문, 사진, 숙소, 동행자 정보는 저장하지 않으며 아직 다녀오지 않은 미래 날짜도 자동으로 제외합니다.

---

## 로컬에서 직접 실행해 보기

```bash
npm install
npm run typecheck
npm test
npm run build
```
