# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview
UOSARCH 교과목 관리 시스템 - A course management system for architecture curriculum with Firebase integration for data persistence and version control.

## Development Commands

### Running the Application
Since this is a client-side web application, it requires a web server:
```bash
# Using Python (if available)
python -m http.server 8000

# Using Node.js http-server (if installed)
npx http-server -p 8000

# Or open index.html directly in a browser
```

### Tests
`cd tests && npm install && npm test` drives the real page against the Firebase emulator (never the live DB). Run it before pushing to `main`, and add a test when fixing a bug. `CHROME_PATH` selects an installed Chrome.

## Architecture Overview

### Source Files
Plain scripts sharing one global scope, loaded in order by `index.html` (`js/01-base.js` … `js/34-value-changes.js`). Order matters: do not turn them into modules or reorder them. See the file table in `README.md`. Bump every `?v=` in `index.html` together with `package.json`.

### Data Flow and State Management
- **Storage**: Firebase Realtime Database only. Nothing is written on page open or on reconnect.
- **Saving**: `writeVersion()` writes the version, `versionList` and `currentVersion` in one atomic `updateFirebase()` call. Write helpers throw on failure; only show a success message after they resolve.
- **Unsaved edits**: `markDataSaved()` / `hasUnsavedChanges()` in `edit-lock.js`. Call `markDataSaved()` after any code that loads or saves a whole version.
- **Edit lock**: viewing is public, editing needs a password checked by `database.rules.json` (never in client code). Any new function that changes data must start with `if (!requireEditor()) return;`.

- **Matrix keys**: `matrixData` and `initialMatrixData` are keyed by course `id`, never by name (two courses may share a name). Old versions in the database are keyed by name; `keyMatrixById()` converts them on load, and they are stored by id the next time they are saved.
- **Criteria sets**: `CRITERIA_SETS` in `js/01-base.js` holds the accreditation criteria (2024: 18, 2018: 26). A version names its set in `matrixTab.criteriaSet` (missing = 2024); `useCriteria()` swaps `CRITERIA_NAMES`, `CRITERIA_GROUPS` and the matrix header on load. Never write 18 in code: use `CRITERIA_NAMES.length`, `emptyMarks()`, `getMarkClass()`.
- **Undo** (`js/13-undo.js`): snapshot based. After each click/drop/input it compares `takeDataSnapshot()`; anything that function covers is undoable without extra code. New editable state must be added to `takeDataSnapshot()`, `captureEditState()` and `restoreEditState()`.
- **Automatic backup** (`js/17-backup.js`): any code that overwrites or removes `versions/<name>` must spread `...await getBackupChanges(name, reason)` into the same `updateFirebase()` call, so the backup and the write succeed or fail together. Stored under `settings/backups` and `settings/backupIndex` (world-readable, like everything in `settings`), newest 20 per version. The UI shows only 지운 버전 (the owner saw no difference between backups and 수정중 records).
- **Plan checks** (`js/18-plan-check.js`): rules live in `getPlanChecks()`; add one `add()` line per rule. `fix` is for likely mistakes, `look` for things to review.
- **Baseline** = the version the edits started from (the owner's rule). Opening or saving a non-draft version makes its own content the baseline (`startFromHere()`); draft records inherit it. An older baseline stored in a legacy version stays selectable (`storedBaseline`). A draft's start can be set by hand (`adoptBaseline()`, `startOverride`). `initialCourses` / `initialMatrixData` never change on saving a draft. While another version is chosen as the base in the 변경 이력 panel (`js/30-baseline-version.js`) these two hold that version and the real ones wait in `ownBaseline`; anything that saves or snapshots must go through `withOwnBaseline()` / `leaveBaselineVersion()`. Each line keeps its × while comparing (`revertToBaseline()`), shown on hover (the owner's choice), and 비교 끝내기 returns to the normal list with 확정 / 초기화 (the owner missed them).
- **Confirm log** (`js/29-confirm-log.js`): 확정 makes the current state the new baseline (`initialCourses`, `initialMatrixData`) and clears the change marks; what had changed is kept in `settings.confirmLog` of the version and shown at the bottom of the 변경 이력 panel, only while a 확정 version is open. There is no per-line ✓ any more: it moved the baseline of one course, so the list no longer matched the start version. `forgetSingleConfirms()` repairs drafts saved with it (`single` entries) when they are opened.
- **Draft groups** (`js/31-draft-records.js`): the owner sees one 수정중 between two 확정 versions. Every save is still its own entry in `versions` (never overwritten); `getVersionGroups()` folds neighbouring drafts into one group for the version list and the 기록 n/m popup beside the version name. `metadata.startedFrom` names the version a record was started from (inherited along records).
- **Auto save** (`js/32-auto-save.js`): 2.5 s after the last edit the state goes to the single slot shown as '자동 저장', a draft with `metadata.auto` (`getPendingRecord()`, `isPending()`), never to a 확정, 안 or numbered record. It is reused after a reload and shown apart from the records (dashed row in the 기록 popup with 저장 / 버리기, not counted in 기록 n/m). 저장 removes `auto`; 확정 absorbs it into the final version. Only pressing 저장 makes a record (the owner does not want auto saves among the records). If one is left and the user edits another version, `settlePending()` asks first. It waits while the user types, drags or has a dialog open. Tests switch it off with `autoSaveOn = false`.
- **Import links** (`js/28-import-versions.js`): `#import=<file>` reads `imports/<file>.json` after asking. A plain bundle adds missing versions only; a `commonValues` bundle fills empty 공통가치 assignments of `into` and its newest draft, with a backup; an `arrange` bundle sets status, order and archive marks only.
- **Version manager list** (`js/08-version-manager.js`, `createDraftGroup()` in `js/31-draft-records.js`): drafts above the newest 확정 are one row, '<시작 버전>에서 이어 고치는 중' (`createWorkItem()`), and its records are never listed here: they are browsed in the 기록 n/m popup at the top (the owner's rule). There a row only opens its record; one footer (이름, 앞 기록과 비교, 확정, 삭제) acts on the record in view. Never repeat the same buttons on every row. Stored names like `20261226_15:18:17 수정중` are never shown; use `getMainName()`, `getRecordLabel()`, `getFullLabel()`. Drafts below a 확정 are folded as '이 확정본이 나오기까지의 안'. Only 확정 makes a final version. `openConfirmDialog()` asks for the name like 저장; it is offered in the version manager bar, the 기록 popup (also for 자동 저장) and the 변경 이력 panel, where it stays for a draft even when nothing differs. There is one 저장: it asks for a name first (`openSaveDialog()`, filled with `2026.12.26 17:41`; unchanged = unnamed record). A named draft, also when named later (`openVersionRename()`), gets the badge 안 (`isNamedProposal()`). Names go through `cleanVersionName()` because a Firebase key cannot hold a full stop. Dates are shown with `formatStamp()`. The owner found a separate 새 버전으로 저장 confusing. `setVersionStatus()` switches between the two. A row has no buttons: clicking selects it, and one bar under the list (`renderVersionActions()`) acts on the selected version (double click opens it). 삭제 must stay visible in that bar (the owner missed it when it was folded). '지금 보는 중' appears once. There are no tabs (the owner could not read the earlier tabbed list).
- **Activities (비교과)** (`js/09-common-values.js`): stored by name only. `getActivityNames()` joins the typed list and the assigned names; change them only through `setActivityNames()` / `toggleActivityValue()`. The owner manages them in 공통가치대응 > 비교과 관리 (`drawActivities()` in `js/16-value-views.js`), also shown inside 과목별 배정.
- **Value changes** (`js/34-value-changes.js`): 공통가치 and 비교과 differences are read straight from `versions[<baseline>]`, so loaded state must be a deep copy of the stored version. `listPendingChanges()` covers courses and matrix only; use `listAllChanges()` for save descriptions and the confirm log. `commonValuesCellTexts` holds typed text only, never the text of blocks.
- **Value table, left side**: the three values are the main part (the owner's rule). 전공필수/전공선택 are narrow, and courses or activities already assigned to a value are dimmed there (`.assigned`, screen only, removed from exports) so the unassigned ones stand out. The border line between the left side and the values, with a small tab at heading height (`.fold-majors`, `foldMajors()` in `js/33-value-layout.js`), folds all four columns by click or drag; the state is remembered and exports always hold the full table. The owner chose this over a text button, a round arrow, a switch and a plain grip, and rejected a separate '배정 안 된 과목' column.
- **Archived versions**: `metadata.archived` hides a version from the main list; the data stays.
- **Fit to screen** (`js/20-fit-page.js`, `body.fit` rules in `style.css`): on desktop every tab uses 13px (`FIT_BASE`, the owner's rule) and only cell padding shrinks to fit one screen; what still does not fit scrolls. Clicking the size value switches the tab to 'auto', which also shrinks the font until it fits. Tables must keep the composition of the normal view: same rows, cells, spans and block stacking. A−/A+ sets a font per tab (`fitManual`); if it overflows, `body.fit-over` lets the table scroll. It re-fits on DOM, tab, edit-lock and resize changes; never let it react to its own class changes. Exports must run inside `withoutFit()`.
- **Editing opens by itself**: 편집 시작 is the only switch. `openTabEditing()` in `js/20-fit-page.js` turns on the edit mode of the shown tab and 편집 끝 turns all off. The per-tab 표 수정 buttons are `hidden` state holders (some code reads their `active` class); the owner found the visible toggle unnecessary. Do not re-render a table while a drag may be in progress.
- **Legend focus** (`js/21-legend-focus.js`): hovering or clicking a color-legend item dims every other course through one generated CSS rule that matches `data-field` / `data-category` on `.course-block` and `.bubble`. New kinds of course blocks need those attributes.
- **Draft views** (`js/22-draft-views.js`, `#drafts`): a temporary, read-only tab with three alternative views of the live data. Editing goes through the existing course dialog. The header of the file says how to remove it.
- **Assigning values by drag** (`js/23-value-drag.js`): in 학년별 흐름, dropping a course chip on a value row adds that value, Shift moves it, the '배정 안 됨' row removes it. The term never changes. All writes go through `toggleCourseValue()`. 분야별 흐름 shows assigned courses only.
- **Buttons**: three places by job. Top row, right side: version box (the name with ▾ opens 버전 관리; the owner removed the separate button), 변경 이력, undo/redo, 저장, 편집 시작/끝 (the owner tried the version buttons beside the title and wanted them on the right). Tab row: font size and 한 화면 맞춤. Filter/legend row, right side: the active tab's buttons (`js/25-tab-tools.js`, moved back for full screen and narrow widths; 분석 has no such row and keeps them in the tab row). Only 저장 and the edit lock carry color or a border. Nothing is hidden in menus: the owner tried that and could not find the buttons. 전체 화면 on desktop hides only the browser's own bars and keeps the whole app interface (`js/26-browser-fullscreen.js`). Default table font is 13px everywhere. The filter/legend row under the tabs is 30px high with 11px text on every tab.
- **Joined matrix tables** (`js/27-joined-tables.js`): the matrix and the table under it must read as one table: no gap, shared vertical lines, also in exports. No version label on the page (tooltip of the title) and no visible scrollbar or empty strip at the bottom in fit mode.
- **Export font size** is in points on paper. `buildExportStage({ points })` narrows the sheet and tightens cell padding; `findLargestPoints()` is the limit for the + button.
- **Move lines** (`js/07-curriculum-arrows.js`): `moveLineStyle` picks the look (default `side`: moves to another term join the middle of the facing sides, up-down moves keep the original top/bottom ends, pale gray dashed, mid gray (#707070) dashed on hover, never blue or black (too strong for the owner); the ghost box a line starts from follows the same two states; the owner rejected `grid`). `shapeMoveLine()` makes the path for screen and export. Pairs come from the DOM (each ghost and its moved course).
- **Fit lens** (`js/24-fit-lens.js`): overlays drawn on top of the table while hovering in fit mode; it never touches the table and has `pointer-events: none`.
- **Messages**: never call `alert()` / `confirm()`. Use `await askUser(text, { yes, danger })`, `tellUser(text)` or `showToast()` (`js/01-base.js`). Before anything that drops unsaved edits use `askToSave(note)` (`edit-lock.js`). First line is the title. All popups share one style block at the end of `style.css`.
- **Mobile** (`js/11-mobile.js`): view only. Wide tables sit in a pan/zoom stage with headings that follow; courses, coverage and comparison become card lists in CSS.

Key global state variables:
- `courses[]` - Main course data array
- `versions{}` - Version history object
- `currentVersion` - Active version identifier
- `changeHistory[]` - Tracks uncommitted changes
- `firebaseInitialized` / `isOnline` - Connection state flags

### Initialization Flow
```
window.onload → init() → initializeFirebase() → loadAllDataFromFirebase() → initializeUI() → renderCourses()/renderMatrix()/etc.
```

### Tab System Architecture
The application uses a tab-based interface with distinct responsibilities:

1. **교과목 관리 (Course Management)** - `showTab('courses')`
   - CRUD operations for courses
   - Drag-and-drop reordering in edit mode
   - Real-time filtering and search

2. **수행평가 매트릭스 (Performance Matrix)** - `showTab('matrix')`
   - One column per performance criterion (see Criteria sets)
   - Inline cell editing with change tracking
   - Excel/PDF export with custom formatting

3. **이수모형 (Curriculum Model)** - `showTab('curriculum')`
   - Semester-based course placement
   - Color coding by category or subject type
   - Drag-and-drop course blocks between cells

4. **분석 및 통계 (Analysis)** - `showTab('analysis')`
   - Auto-calculated statistics
   - Chart.js visualizations
   - Performance criteria coverage analysis

5. **공통가치대응 (Common Values)** - `showTab('commonValues')`
   - Bubble graph (`js/12-value-graph.js`): SVG, no graph library. Draggable course boxes, one blob per value, links for same term (solid) and same field (dashed). Four invisible lines split the plane and `keepInZone()` keeps each course on the side its values allow, so it is never inside a value region it does not belong to, also while dragging. Keep that property when changing the layout. The animation loop must stop when everything is at rest. `js/16-value-views.js` owns `renderCommonValuesNetworkGraph()` and switches between this graph and two other views on the left; `js/33-value-layout.js` owns the right side (table, 과목별 배정 or 비교과 관리) and the draggable divider; the selected course is shared through `graphState.node`.
   - Course categorization by common values
   - Drag-and-drop block management

### Edit Mode System
Each tab has independent edit mode controls:
- `toggleEditMode()` - Matrix tab
- `toggleEditModeCourses()` - Courses tab  
- `toggleEditModeCurriculum()` - Curriculum tab
- `toggleEditModeCommonValues()` - Common values tab

### Change Tracking System
- Changes are tracked in `changeHistory[]` array
- Visual indicators show pending changes
- Batch confirmation via `confirmAllChanges()`
- Changes persist to Firebase on confirmation

### Version Control Implementation
- Versions stored in `versions{}` object with timestamps
- Each version contains complete snapshot of:
  - Course data
  - Matrix cell data
  - Curriculum placements
  - Common values assignments
- Version navigation: 버전 관리 for versions, the 기록 popup for records; there are no ◀▶ buttons beside the name (the owner removed them)
- 저장 = `saveCurrentVersion()`: always a new version named `<date>_<time> 수정중` (`metadata.status: 'draft'`), baseline and change marks kept. 확정 = `confirmAllChanges()`: adds no draft record; a manually saved record confirmed unchanged gets `metadata.confirmedAs`. It adds a separate `<date>_<time> 확정` version (`'final'`) with a new baseline. Neither overwrites. Both go through `writeVersion()`; `renameVersion()` names a record and refuses an existing name.
- `getVersionOrder()` is newest first

### Export System (`image-export.js`)
- The visible table is cloned off screen, fitted to fill one landscape A3 page (always landscape), then measured: every painted box, line and text run becomes an entry in one display list.
- Preview and PDF (browser print dialog) use that list as SVG, so text and lines stay vector and searchable. The PNG draws the same list on a canvas. Do not render the outputs separately: they would drift apart.
- Reports (`js/19-report.js`) build a sheet off screen and pass it to the same dialog. SheetJS is loaded from the CDN only when an Excel file is requested.

### Firebase Integration Points
- Connection monitoring via `.info/connected` ref
- Path structure:
  - `/courses` - Course data
  - `/versions` - Version history
  - `/currentVersion` - Active version
  - `/matrixData` - Matrix cell contents
  - `/curriculumData` - Curriculum placements

### Event Handling Patterns
- Inline cell editing uses blur/keydown events
- Drag-and-drop via HTML5 draggable API
- Table sorting via click handlers on headers
- Real-time filtering via input/change events