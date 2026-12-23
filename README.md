# 🌱 Daily Grass

네이버 블로그 공개 RSS를 기반으로 **블로그 발행일과 카테고리별 실제 활동일(여행, 맛집, 소비 등)**을 GitHub 잔디처럼 시각화하는 정적 위젯 생성기입니다.

별도 API 서버·DB·로그인 없이 **Node.js + TypeScript CLI + GitHub Actions + GitHub Pages**만으로 무료 운영할 수 있습니다.

## 미리보기

### 최근 12주 기본형 (170px)
![일상 수집 기록 12주 위젯](./docs/widget.png)

### 1년(52주) 가로 스크롤형 (좌우 이동)
![일상 수집 기록 52주 가로 위젯](./docs/widget-scroll.png)

---

## 다른 분이 직접 따라 쓰는 가이드 (5분 설정)

내 네이버 블로그에도 똑같은 일상 잔디 위젯을 달고 싶다면 아래 순서대로 진행하면 됩니다.

### 1단계. 저장소 Fork 하기
1. 이 저장소 우측 상단의 **Fork** 버튼을 눌러 본인 GitHub 계정으로 복제합니다.
2. 복제한 저장소의 `data/records.json` 파일이 있다면 비우거나 삭제한 뒤 시작하세요. (초기 실행 시 본인 블로그 RSS로 새로 생성됩니다.)

### 2단계. 내 블로그 설정 수정 (`config/default.config.json`)
`config/default.config.json` 파일에서 본인 블로그에 맞게 아래 항목만 바꾸면 됩니다.

```json
{
  "blogId": "여기에_본인_네이버블로그_ID",
  "blogUrl": "https://blog.naver.com/여기에_본인_네이버블로그_ID",
  "title": "내 일상 기록",
  "pagesBaseUrl": "https://본인GitHub아이디.github.io/daily-grass",
  "activityTypes": [
    {
      "id": "travel",
      "label": "여행",
      "categories": ["여행 카테고리 이름"],
      "dateLabels": ["여행일", "방문일"],
      "color": "#A5CCE7",
      "enabled": true,
      "order": 1
    },
    {
      "id": "food",
      "label": "맛집",
      "categories": ["맛집 카테고리 이름"],
      "dateLabels": ["방문일"],
      "color": "#F2CB9D",
      "enabled": true,
      "order": 2
    }
  ]
}
```

- **카테고리 추가/삭제**: `activityTypes` 배열에 항목을 넣거나 빼기만 하면 코드 수정 없이 색상·범례·통계가 자동 반영됩니다.
- **색상 우선순위**: 같은 날 여러 활동이 겹치면 `order` 숫자가 작은 활동의 대표 색상이 표시됩니다. (발행일 색상은 가장 낮은 우선순위)
- **글 작성 시 날짜 메모 팁**: 네이버 RSS는 본문 앞부분(약 500~600자)만 제공하므로, 글 상단에 `방문일: 2026년 12월 15일` 또는 `여행일: 2026년 12월 13일 ~ 12월 15일`처럼 적어두면 자동으로 인식됩니다.

### 3단계. GitHub Pages 켜기
1. 본인 저장소의 **Settings → Pages**로 이동합니다.
2. **Build and deployment → Source**를 `Deploy from a branch`로 선택합니다.
3. **Branch**를 `main` / `/docs`로 지정하고 **Save**를 누릅니다.

### 4단계. GitHub Actions로 첫 위젯 생성
1. 저장소 상단 **Actions** 탭 → **Update Daily Grass Widget** 클릭 → **Run workflow**를 실행합니다.
2. 완료되면 매일 자정(00:15 KST)에 자동으로 RSS를 수집해 위젯 이미지를 갱신합니다.
3. `https://본인GitHub아이디.github.io/daily-grass/`에 접속해 위젯 미리보기와 퍼가기 코드를 확인합니다.

### 5단계. 네이버 블로그에 위젯 등록하기
1. 네이버 블로그 **관리 → 꾸미기 설정 → 레이아웃·위젯 설정 → 위젯 직접등록**으로 이동합니다.
2. 아래 두 가지 중 원하는 코드를 복사해 붙여넣습니다. (`pagesBaseUrl`과 `blogUrl`을 본인 주소로 교체)

**A. 1년(52주) 가로 스크롤형 (좌우로 월 넘겨보기)**
```html
<div style="width:170px;overflow-x:auto;-webkit-overflow-scrolling:touch"><a href="https://blog.naver.com/본인ID" target="_blank" rel="noopener"><img src="https://본인GitHub아이디.github.io/daily-grass/widget-scroll.png" width="642" height="197" alt="일상 수집 기록 1년 가로 잔디 위젯" style="border:0;display:block;max-width:none"></a></div>
```
> 참고: 네이버 블로그 환경에 따라 `overflow-x:auto` 스타일이 제한될 수 있습니다. 가로 스크롤이 동작하지 않으면 아래 **최근 12주 기본형**을 사용해 주세요.

**B. 최근 12주 기본형 (170px 고정)**
```html
<a href="https://blog.naver.com/본인ID" target="_blank" rel="noopener"><img src="https://본인GitHub아이디.github.io/daily-grass/widget.png" width="170" height="197" alt="일상 수집 기록 잔디 위젯" style="border:0;display:block"></a>
```

---

## 선택적 수동 보정 (`config/overrides.json`)

네이버 RSS는 최근 글 위주로만 제공되므로, 과거 기록을 채우거나 잘못 잡힌 날짜를 제외하고 싶을 때 `config/overrides.example.json`을 복사해 `config/overrides.json`을 만들어 사용할 수 있습니다.

- `add`: 누락된 과거 활동일 추가 (완료된 과거 날짜만 권장)
- `exclude`: 특정 GUID 또는 날짜 제외

## 개인정보 및 공개 범위 안내

- 이 프로젝트는 **공개 저장소 + GitHub Pages**로 동작합니다.
- `data/records.json`에는 게시글 GUID, 링크, 발행일, 추출된 활동 날짜만 저장하며 **제목·본문·사진·숙소·동행자 정보는 저장하지 않습니다.**
- 아직 다녀오지 않은 미래 일정은 자동 수집 및 수동 보정 모두에서 제외됩니다.

---

## 로컬 개발 명령어

```bash
npm install
npm run typecheck
npm test
npm run build
```
