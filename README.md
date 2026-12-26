# UOSARCH 교과목 관리 시스템

서울시립대 건축학부의 교과목, 수행평가 매트릭스, 이수모형을 한곳에서 관리하는 웹앱입니다.

앱: https://artchijun.github.io/uos-matrix/

## 쓰는 법

- **보기**: 누구나 로그인 없이 볼 수 있습니다. 휴대폰과 태블릿은 보기 전용입니다.
- **편집**: 오른쪽 위 `편집 시작`에서 비밀번호를 넣으면 모든 탭의 표를 바로 고칠 수 있습니다.
- **저장**: 지금 보고 있는 버전에 덮어쓰기 (Ctrl+S)
- **저장**: 누르면 이름을 묻습니다. 채워진 날짜·시각을 그대로 두면 보통 기록이고, 이름을 적으면 `안`으로 표시됩니다. 이름은 `기록` 창에서 나중에 바꿀 수 있습니다. `# $ [ ] /`는 쓸 수 없습니다.
- **버전 이름** (`▾`): 누르면 버전 관리가 열립니다. 옆의 `기록 5/5`에서는 고치며 저장한 기록을 찾아보고, 이름 붙이고, 비교하고, 지웁니다.

## 비밀번호 바꾸기

[Firebase 콘솔](https://console.firebase.google.com/project/uosmatrix/database/uosmatrix-default-rtdb/rules)의 규칙 4번 줄에서 작은따옴표 안의 글자를 바꾸고 `게시`를 누릅니다. 앱은 고칠 필요가 없습니다.

비밀번호를 이 저장소에 올리지 마세요. 저장소의 `database.rules.json`에는 자리 표시 글자만 둡니다.

## 되살리기와 백업

**작업하던 내용**: 저장할 때마다 수정중 기록이 새로 남습니다. 버전 이름 옆 `기록`에서 봅니다.

**지운 버전**: 버전 이름을 눌러 여는 버전 관리의 맨 아래 `지운 버전`에서 되살립니다. 편집을 시작할 때 이름을 적으면 저장한 사람으로 남으며, 사이트를 여는 누구나 볼 수 있습니다.

**파일로**: `편집 시작` → 버전 이름 `▾` → `버전 파일 내보내기`. 기록은 모두 같은 DB 안에 있으니, 중요한 때에는 파일로도 받아 두세요.

## 개발

```bash
python -m http.server 8000   # http://localhost:8000
```

`main`에 올리면 공개 주소에 바로 반영됩니다. 로컬에서 열어도 실제 DB에 연결되니 저장할 때 주의하세요.

| 파일 | 내용 |
|---|---|
| `index.html`, `style.css` | 화면 |
| `edit-lock.js` | 편집 비밀번호, 저장 안 한 수정 확인 |
| `js/01-base.js` | Firebase 읽기·쓰기, 전역 상태, 변경 이력 |
| `js/02-startup.js` | 시작할 때 데이터 불러오기 |
| `js/03-courses-matrix.js` | 교과목 표, 매트릭스, 탭 전환 |
| `js/04-titles-stats.js` | 제목 편집, 정렬, 통계 |
| `js/05-curriculum.js` | 이수모형 |
| `js/06-versions.js` | 버전 저장·복원·삭제 |
| `js/07-curriculum-arrows.js` | 이수모형 이동 화살표 |
| `js/08-version-manager.js` | 버전 관리 창 |
| `js/09-common-values.js` | 공통가치대응 표 |
| `js/10-tables-filters.js` | 하부 표, 필터, 색상 범례 |
| `js/11-mobile.js` | 모바일 화면 |
| `js/12-value-graph.js` | 공통가치 버블 그래프 (원리는 파일 첫머리에 적어 둠) |
| `js/13-undo.js` | 되돌리기·다시 하기 |
| `js/14-compare.js` | 두 버전 비교 |
| `js/15-criteria-coverage.js` | 수행평가 기준별 충족 분석 |
| `js/16-value-views.js` | 공통가치 보기 네 가지: 버블 그래프, 학년별 흐름, 분야별 흐름, 눌러서 배정 |
| `js/17-backup.js` | 지우거나 덮어쓴 내용 자동 보관, 지운 버전 되살리기 |
| `js/18-plan-check.js` | 개편안 자동 점검 |
| `js/19-report.js` | 점검·비교 보고서 (PDF·이미지·엑셀) |
| `js/20-fit-page.js` | 컴퓨터에서 탭마다 한 화면에 맞추기, 공통가치 표 끌기 안내 |
| `js/21-legend-focus.js` | 색상 범례를 가리키면 해당 과목만 강조 |
| `js/23-value-drag.js` | 학년별 흐름에서 과목을 끌어 공통가치 배정 |
| `js/24-fit-lens.js` | 한 화면 맞춤에서 가리킨 줄과 칸 강조, 큰 글자 쪽지 |
| `js/25-tab-tools.js` | 탭의 기능 단추를 글자 크기·한 화면 맞춤과 함께 탭 줄 오른쪽에 둠 (컴퓨터) |
| `js/26-browser-fullscreen.js` | '전체 화면': 우리 화면은 두고 브라우저의 제목 표시줄·주소창·탭만 숨김 |
| `js/27-joined-tables.js` | 매트릭스 본표와 아래 표의 세로선을 맞춰 한 표처럼 이음 |
| `js/28-import-versions.js` | `imports/`의 버전 묶음을 묻고 넣음 (주소 뒤 `#import=이름`). `commonValues` 묶음은 있는 버전의 빈 공통가치 배정만 채움 |
| `js/29-confirm-log.js` | 확정할 때 바뀐 목록을 남기고 변경 이력 창에 보여 줌 |
| `js/33-value-layout.js` | 공통가치대응의 그래프·표 너비 조절, 오른쪽 '표 / 눌러서 배정' |
| `js/34-value-changes.js` | 공통가치·비교과 배정의 변경 이력 (기준 버전과 비교, 되돌리기) |
| `js/32-auto-save.js` | 고친 내용을 수정중 기록에 자동 저장 |
| `js/31-draft-records.js` | 두 확정본 사이의 저장을 '수정중' 하나로 묶고 그 안의 기록을 찾아봄, 매트릭스 점의 높이 맞춤 |
| `js/30-baseline-version.js` | 변경 이력의 기준을 다른 버전으로 바꿔 차이를 표에 표시 |
| `js/22-draft-views.js` | 임시 탭 '새 보기': 입면도, 과목 색인, 기준 직조 |
| `image-export.js` | A3 가로 PDF·이미지 내보내기 |
| `database.rules.json` | DB 접근 규칙 |
| `tests/` | 화면 시험. 실제 DB 대신 에뮬레이터를 쓴다 |

버전을 올릴 때는 `index.html`의 `?v=` 값과 `package.json`의 `version`을 함께 바꿉니다.

### 시험

```bash
cd tests
npm install
npx playwright install chromium
npm test
```

Node 20 이상과 Java 21이 필요합니다. `main`에 올리면 GitHub에서도 저절로 돌며, 결과는 저장소의 Actions 탭에 나옵니다.
