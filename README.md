# 🌱 Daily Grass

네이버 블로그 공개 RSS를 기반으로 **블로그 발행일과 카테고리별 실제 활동일(여행, 맛집, 소비 등)**을 GitHub 잔디처럼 시각화하는 정적 위젯 생성기입니다.

별도 API 서버·DB·로그인 없이 **Node.js + TypeScript CLI + GitHub Actions + GitHub Pages**만으로 동작합니다.

## 미리보기

![일상 수집 기록 위젯](./docs/widget.png)

## 주요 기능

- **독립적인 활동 집계**: 발행일(`pubDate`)과 카테고리별 실제 활동일(여행일, 방문일, 구매일/기록일 등)을 독립적으로 기록합니다.
- **대표 색상 우선순위**: 같은 날 여러 활동이 겹치면 `여행 > 맛집 > 소비 > 발행` 순서로 대표 색상 하나를 표시하며, 원본 집계와 통계는 그대로 유지합니다.
- **파스텔톤 4색 기본 팔레트** (보라색 제외):
  - 블로그 발행: 세이지 민트 `#A4C9AE`
  - 여행: 파우더 블루 `#A5CCE7`
  - 맛집 방문: 피치 오렌지 `#F2CB9D`
  - 소비/리뷰: 뮤트 틸 `#8ABFBE`
  - 기록 없음: 웜 그레이 `#EEEBE5` / 미확인·예정: 점선 테두리
- **설정 기반 확장**: `config/default.config.json`의 `activityTypes`만 수정하면 코드 변경 없이 새 카테고리와 색상을 추가할 수 있습니다.
- **최소 공개 데이터**: `data/records.json`에는 GUID, 링크, 발행일, 추출된 활동 날짜만 저장하며 제목·본문·사진·위치·동행자는 저장하지 않습니다.

## 사용 방법

```bash
npm install
npm run typecheck
npm test
npm run build
```

- `npm run fetch`: 네이버 공개 RSS(`https://rss.blog.naver.com/{blogId}.xml`)를 수집해 `data/records.json`에 GUID 단위로 멱등 병합합니다.
- `npm run render`: `docs/widget.png`, `docs/widget.svg`, `docs/embed.html`, `docs/embed-fallback.html`, `docs/index.html`을 생성합니다.
- `npm run build`: `fetch` + `render`를 순서대로 실행합니다.

## 수동 보정 (`config/overrides.json`)

RSS 범위 밖의 과거 기록을 추가하거나 특정 오탐을 제외하려면 `config/overrides.example.json`을 참고해 `config/overrides.json`을 생성하세요. 완료된 과거 활동만 추가하는 것을 권장합니다.

## GitHub Pages 활성화 및 네이버 블로그 위젯 등록

1. 저장소 **Settings → Pages → Build and deployment**에서 **Source: Deploy from a branch**, **Branch: `main` / `/docs`**로 설정합니다.
2. 배포 완료 후 `https://eottabom.github.io/daily-grass/`에서 위젯 미리보기와 퍼가기 코드를 확인합니다.
3. 네이버 블로그 **관리 → 꾸미기 설정 → 레이아웃·위젯 설정 → 위젯 직접등록**에서:
   - 날짜별 클릭 링크가 필요하면 `docs/embed.html` (이미지 맵, 2,000바이트 제한 이내일 때)
   - 단순 링크 또는 코드 길이 제한 초과 시 `docs/embed-fallback.html`
   을 붙여넣어 등록합니다.
