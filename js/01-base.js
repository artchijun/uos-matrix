// Firebase 설정
const firebaseConfig = {
    apiKey: "AIzaSyAK6GWqYbhv19jTgzVxzXNRdVODFtLMKCA",
    authDomain: "uosmatrix.firebaseapp.com",
    databaseURL: "https://uosmatrix-default-rtdb.firebaseio.com",
    projectId: "uosmatrix",
    storageBucket: "uosmatrix.firebasestorage.app",
    messagingSenderId: "208876542369",
    appId: "1:208876542369:web:a50a4d20468bfb4c8b13e0"
};


// Firebase 초기화
let db;
let firebaseInitialized = false;
let isOnline = navigator.onLine;

// Firebase 초기화 및 데이터베이스 연결
function initializeFirebase() {
    try {
        if (typeof firebase !== 'undefined') {
            // Firebase 앱이 이미 초기화되었는지 확인
            if (!firebase.apps.length) {
                firebase.initializeApp(firebaseConfig);
            } else {
                firebase.app(); // 이미 초기화된 앱 사용
            }
            db = firebase.database();
            firebaseInitialized = true;
            
            // 연결 상태 모니터링. 처음 연결되기 전의 '끊김' 신호는 알리지 않는다
            let wasOnline = false;
            db.ref('.info/connected').on('value', function(snap) {
                isOnline = snap.val() === true;
                if (isOnline) {
                    showConnectionStatus('');
                    wasOnline = true;
                    // 접속만으로는 아무것도 쓰지 않는다. (메모리의 옛 데이터가 남의 수정을 덮어쓰는 문제 방지)
                } else if (wasOnline) {
                    showConnectionStatus('인터넷 연결이 끊겼습니다. 다시 연결될 때까지 저장할 수 없습니다.');
                }
            });
        } else {
            firebaseInitialized = false;
            showConnectionStatus('데이터베이스에 연결하지 못했습니다. 새로고침해 주세요.');
        }
    } catch (error) {
        firebaseInitialized = false;
        showConnectionStatus('데이터베이스에 연결하지 못했습니다. 새로고침해 주세요.');
    }
}

// 알림과 확인. 첫 줄은 제목, 나머지는 설명으로 보인다. 브라우저 기본 창 대신 쓴다.
function openAskDialog(text, { yes = '확인', danger = false, no = '취소', other = '' } = {}) {
    const [title, ...rest] = text.split('\n'), before = document.activeElement;
    const dialog = document.body.appendChild(document.createElement('dialog'));
    dialog.className = 'ask-dialog';
    dialog.innerHTML = '<h2></h2><p></p><div class="edit-lock-actions"><button type="button" class="btn btn-secondary"></button><button type="button" class="btn btn-secondary"></button><button type="button" class="btn btn-primary"></button></div>';
    const [cancel, second, ok] = dialog.querySelectorAll('button');
    dialog.querySelector('h2').textContent = title;
    dialog.querySelector('p').textContent = rest.join('\n').trim();
    cancel.textContent = no; cancel.hidden = !no; second.textContent = other; second.hidden = !other; ok.textContent = yes;
    ok.classList.toggle('danger', danger);
    return new Promise(resolve => {
        const done = answer => { resolve(answer); dialog.remove(); if (before?.isConnected) before.focus({ preventScroll: true }); };
        ok.onclick = () => done(true);
        second.onclick = () => done('other');
        cancel.onclick = () => done(false);
        dialog.addEventListener('cancel', event => { event.preventDefault(); done(false); });
        dialog.showModal();
        (danger ? cancel : ok).focus();
    });
}
const askUser = (text, options) => openAskDialog(text, options);
const tellUser = text => openAskDialog(text, { no: '' });

// 연결 문제 알림. 빈 글을 주면 숨긴다
function showConnectionStatus(message) {
    let bar = document.getElementById('connectionStatus');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'connectionStatus';
        bar.setAttribute('role', 'status');
        document.body.appendChild(bar);
    }
    bar.textContent = message;
    bar.hidden = !message;
}

// Firebase 쓰기 공통 처리: 성공했을 때만 정상 반환하고, 실패하면 이유를 담아 예외를 던진다.
const FIREBASE_WRITE_TIMEOUT_MS = 15000;

async function runFirebaseWrite(write) {
    if (!firebaseInitialized) throw new Error('데이터베이스에 연결되지 않았습니다.');
    if (!isOnline) throw new Error('인터넷 연결이 끊겨 있습니다.');
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('서버 응답이 없습니다. 저장되었는지 확인할 수 없으니 새로고침 전에 다시 저장해주세요.')), FIREBASE_WRITE_TIMEOUT_MS);
    });
    try {
        await Promise.race([write(), timeout]);
    } catch (error) {
        const text = `${error && error.code || ''} ${error && error.message || ''}`;
        if (/permission[_ ]denied/i.test(text)) {
            throw new Error('편집 권한이 없습니다. 편집을 끝냈다가 비밀번호를 다시 입력해주세요.');
        }
        throw error;
    } finally {
        clearTimeout(timer);
    }
}

// Firebase에 데이터 저장 (실패 시 예외)
function saveDataToFirebase(path, data) {
    return runFirebaseWrite(() => db.ref(path).set(data));
}

// 여러 경로를 한 번에 저장 (전부 성공하거나 전부 실패)
function updateFirebase(changes) {
    return runFirebaseWrite(() => db.ref().update(changes));
}

// Firebase에서 데이터 로드 (실패 시 예외 — 빈 데이터로 오해해 덮어쓰는 일을 막는다)
async function loadDataFromFirebase(path) {
    if (!firebaseInitialized) throw new Error('데이터베이스에 연결되지 않았습니다.');
    const snapshot = await db.ref(path).once('value');
    return snapshot.val();
}

// 서버의 버전 목록을 배열로 읽기
async function loadServerVersionList() {
    const list = await loadDataFromFirebase('versionList');
    return list ? Object.values(list).filter(Boolean) : [];
}

// Firebase 경로에 쓸 수 없는 글자 검사
// 이름은 DB의 열쇠라 마침표를 쓸 수 없다. '2026.12.26 회의안'처럼 적으면 똑같이 보이는 글자(U+2024)로 바꿔 저장한다
const cleanVersionName = text => text.trim().replace(/\./g, '\u2024');

function getVersionNameError(name) {
    if (!name) return '버전 이름을 입력해주세요.';
    if (/[.#$\[\]\/\x00-\x1f\x7f]/.test(name)) return '이름에는 # $ [ ] / 를 쓸 수 없습니다.';
    return '';
}

// Firebase에서 모든 데이터 로드
async function loadAllDataFromFirebase() {
    if (!firebaseInitialized) {
        return false;
    }
    
    
    try {
        // 버전 목록 로드
        const versionList = await loadDataFromFirebase('versionList');
        if (versionList && Array.isArray(versionList)) {
            
            // 각 버전 데이터를 개별적으로 로드
            versions = {};
            const loaded = await Promise.all(versionList.map(name => loadDataFromFirebase(`versions/${name}`)));
            versionList.forEach((name, i) => { if (loaded[i]) versions[name] = loaded[i]; });
            
            // 로컬 스토리지 사용 안 함
        } else {
            // 기존 방식으로 전체 버전 데이터 로드 시도
            const firebaseVersions = await loadDataFromFirebase('versions');
            if (firebaseVersions) {
                versions = firebaseVersions;
            }
        }
        
        // 현재 버전 로드
        const firebaseCurrentVersion = await loadDataFromFirebase('currentVersion');
        if (firebaseCurrentVersion) {
            currentVersion = firebaseCurrentVersion;
        }
        
        // 버전 순서 로드
        const firebaseVersionOrder = await loadDataFromFirebase('versionOrder');
        if (firebaseVersionOrder && Array.isArray(firebaseVersionOrder)) {
            // versionOrder는 메모리에만 유지, localStorage 사용하지 않음
            window.versionOrder = firebaseVersionOrder;
        }
        
        // 설정 데이터 로드
        const firebaseDesignSettings = await loadDataFromFirebase('settings/design');
        if (firebaseDesignSettings) {
            designSettings = firebaseDesignSettings;
        }
        
        // 제목들은 버전 데이터에서 관리됨 - localStorage 사용하지 않음
        
        return true;
        
    } catch (error) {
        showToast('클라우드 데이터 로드에 실패했습니다.');
        return false;
    }
}

// 전역 변수
let editingIndex = -1;

// 화살표 스타일 설정 (기본값: 'straight-curve')
let arrowStyle = 'straight-curve';
let filteredCourses = null;
let isEditMode = false;
let isEditModeMatrix = false;
let isEditModeCurriculum = false;
let showChangesModeMatrix = true; // 매트릭스 탭 보기 모드 (true: 변경사항 표시, false: 변경사항 적용)
let deletedCoursesData = {}; // 삭제된 과목들의 전체 데이터 저장 (속성 유지용)
let editingDeletedCourseId = null; // 현재 편집 중인 삭제된 과목의 ID
let designSettings = {
    tableBgColor: '#ffffff',
    headerBgColor: '#2c3e50',
    headerTextColor: '#ffffff',
    borderColor: '#dee2e6',
    fontSize: '14px',
    fontFamily: "'Noto Sans KR', sans-serif",
    rowHeight: '50px',
    cellPadding: '12px',
    borderWidth: '1px',
    hoverEffect: 'background'
};

// 정렬 관련 전역 변수
let currentSortColumn = null;
let currentSortDirection = 'asc';

// 매트릭스 필터링 관련 전역 변수
let filteredMatrixCourses = null;

// 교과목 데이터 (초기값)
let courses = [];

// 이수모형 버전 관리 변수


// 수행평가 매트릭스 데이터
// 구조: { "교과목명": [평가기준마다 하나씩, 값 배열] }
// 값 의미: 0=없음, 0.5=◐(부분), 1=●(완전)
// 컬럼 순서: CRITERIA_NAMES의 순서
let matrixData = {};

// 수행평가 기준 배열
const performanceCriteria = Array.from({ length: 40 }, (_, i) => `PO${i + 1}`);

/* 건축학교육인증 기준이 바뀌면 평가기준의 수와 이름도 바뀐다. 버전마다 matrixTab.criteriaSet에 어느 기준인지 적고, 없으면 2024년 기준이다.
   이름과 묶음은 useCriteria()가 바꾸므로 18이라는 수를 코드에 직접 쓰지 않는다. */
const CRITERIA_SETS = {
    2024: {
        groups: [['건축적사고', 4], ['설계', 7], ['기술', 5], ['실무', 2]],
        joinAt: [1, 2, 4, 9, 15], // 아래 표의 세로선이 맞닿는 기준 (0부터)
        names: ['건축과 예술 및 과학기술', '세계 건축의 역사와 문화', '한국 건축과 전통', '건축과 사회',
            '형태 및 공간구성', '대지와 외부공간 계획', '안전 설계', '건축재료와 구성방법', '건물시스템 통합설계', '건축과 도시설계', '연구기반 종합설계',
            '구조원리', '구조시스템', '환경조절 시스템', '건축설비 시스템', '시공 및 건설관리',
            '프로젝트수행과 건축사무소운영', '건축사법과 건축법 및 관계법령']
    },
    2018: {
        groups: [['건축적사고', 6], ['설계', 10], ['기술', 6], ['실무', 4]],
        joinAt: [2, 4, 7, 14, 21],
        names: ['건축과 과학기술 및 예술', '세계 건축의 역사와 문화', '한국 건축과 전통', '건축과 사회', '인간행태와 공간', '지속가능한 건축과 도시',
            '건축 소통능력', '형태 및 공간구성', '조사 및 분석', '대지 계획', '무장애 설계', '안전 및 피난 설계', '건물시스템 통합설계', '리모델링 설계', '건축과 도시설계', '종합 설계',
            '구조원리와 시스템', '환경 조절 시스템', '건축 설비 시스템', '디지털 활용기술', '건축재료와 구성방법', '시공 및 건설관리',
            '건축사의 책임과 직업윤리', '프로젝트 수행과 건축사의 역할', '건축사 사무소의 운영과 관리', '건축법 및 관계 법령']
    }
};
let criteriaSet = '2024';
let CRITERIA_NAMES = CRITERIA_SETS[criteriaSet].names;
let CRITERIA_GROUPS = groupCriteria(criteriaSet); // [이름, 시작, 끝]

function groupCriteria(id) {
    let at = 0;
    return CRITERIA_SETS[id].groups.map(([name, count]) => [name, at, at += count]);
}

const emptyMarks = () => new Array(CRITERIA_NAMES.length).fill(0);

// 기준 번호가 속한 묶음의 색 이름
function getMarkClass(index) {
    return ['matrix-mark-thinking', 'matrix-mark-design', 'matrix-mark-tech', 'matrix-mark-practice'][CRITERIA_GROUPS.findIndex(([, from, to]) => index >= from && index < to)] || '';
}

// 버전을 열 때 그 버전의 평가기준으로 바꾼다. 매트릭스 머리글도 다시 그린다
function useCriteria(id) {
    id = CRITERIA_SETS[id] ? String(id) : '2024';
    if (id === criteriaSet) return;
    criteriaSet = id;
    CRITERIA_NAMES = CRITERIA_SETS[id].names;
    CRITERIA_GROUPS = groupCriteria(id);
    const rows = document.querySelectorAll('#matrixTable thead tr');
    const group = i => CRITERIA_GROUPS.findIndex(([, from, to]) => i >= from && i < to);
    rows[0].cells[1].colSpan = CRITERIA_NAMES.length;
    [...rows[1].cells].slice(5).forEach(th => th.remove());
    rows[1].insertAdjacentHTML('beforeend', CRITERIA_GROUPS.map(([name, from, to], g) => `<th colspan="${to - from}" data-group="${g}">${name}</th>`).join(''));
    rows[2].innerHTML = CRITERIA_NAMES.map((_, i) => `<th data-group="${group(i)}">${i + 1}</th>`).join('');
    rows[3].innerHTML = CRITERIA_NAMES.map((name, i) => `<th data-group="${group(i)}">${name}</th>`).join('');
    document.getElementById('matrixTable').classList.toggle('many-criteria', CRITERIA_NAMES.length > 18);
    window.dispatchEvent(new Event('criteriachange'));
}

/* 매트릭스 값은 과목 id로 찾는다. 예전 버전은 과목명으로 저장되어 있어 읽을 때 id로 바꾼다.
   같은 이름의 과목이 둘이면 값을 각각 나눠 갖는다. 앞에 준 과목 목록이 먼저다. */
function keyMatrixById(matrix, ...courseLists) {
    const byId = {};
    courseLists.forEach(list => (list || []).forEach(course => {
        const values = matrix?.[course.id] || matrix?.[course.courseName];
        if (!byId[course.id] && Array.isArray(values)) byId[course.id] = [...values];
    }));
    return byId;
}

function escapeHtml(text) {
    return String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// --- 전역 변수 추가 ---
let curriculumCellTexts = {};

// 공통가치대응 편집 모드 전역 변수
let isEditModeCommonValues = false;

// 공통가치대응 셀 편집 중인지 확인하는 전역 변수
let isCommonValuesCellEditing = false;

// 전체 버전 관리 변수
let currentVersion = '기본';
let versions = {};

// 변경 이력 저장
let changeHistory = [];

// --- 실시간 변경 요약용 초기 상태 저장 변수 ---
let initialCourses = [];
let initialMatrixData = {};

// 전역 placeholder 추적 변수
let currentDragPlaceholder = null;

// 모든 placeholder 제거 함수
function clearAllPlaceholders() {
    // 모든 drag-preview-block 제거
    document.querySelectorAll('.drag-preview-block').forEach(block => {
        block.remove();
    });
    
    // 드래그 인디케이터 제거
    const indicator = document.querySelector('.drag-preview-indicator');
    if (indicator) {
        indicator.remove();
    }
    
    // 모든 블록 스타일 초기화
    document.querySelectorAll('.course-block').forEach(block => {
        block.style.transform = '';
        block.style.transition = '';
        block.style.boxShadow = '';
        block.style.opacity = '';
        block.style.border = '';
        block.style.background = '';
    });
    
    // 드롭 위치 데이터 및 initialized 플래그 초기화
    document.querySelectorAll('.block-wrap').forEach(wrap => {
        delete wrap.dataset.dropTarget;
        delete wrap.dataset.dropPosition;
        delete wrap.dataset.initialized;
    });
    
    currentDragPlaceholder = null;
}

// 학년학기 표시 형식 변환 함수
function formatYearSemester(yearSemester) {
    if (!yearSemester) return '';
    
    // 이미 간단한 형식인지 확인 (예: "4-1", "4-2", "4-1/2")
    if (yearSemester.match(/^\d+-(1|2|1\/2|계절|구분없음)$/)) {
        // "1,2"를 "1/2"로 변환
        if (yearSemester.includes('-1,2')) {
            return yearSemester.replace('-1,2', '-1/2');
        }
        return yearSemester;
    }
    
    // "학년" 포함 형식 변환 (예: "4학년-1학기" → "4-1")
    if (yearSemester.includes('학년')) {
        const yearMatch = yearSemester.match(/(\d+)학년/);
        if (yearMatch) {
            const year = yearMatch[1];
            if (yearSemester.includes('1학기')) {
                return `${year}-1`;
            } else if (yearSemester.includes('2학기')) {
                return `${year}-2`;
            } else if (yearSemester.includes('계절')) {
                return `${year}-계절`;
            } else if (yearSemester.includes('구분없음') || !yearSemester.includes('학기')) {
                return `${year}-1/2`;
            }
        }
    }
    
    // 기존 형식 (예: "1-1", "2-2", "3-계절" 등) 처리
    const parts = yearSemester.split('-');
    if (parts.length === 2) {
        const year = parts[0];
        const semester = parts[1];
        
        if (semester === '구분없음') {
            return `${year}-1/2`;
        } else if (semester === '1,2') {
            return `${year}-1/2`;
        }
    }
    
    return yearSemester;
}

// --- 실시간 변경 요약(diff) 함수 ---
function getCurrentDiffSummary() {
    const summary = [];
    // id 기준 매핑
    const initialMap = {};
    initialCourses.forEach(c => { if (c.id) initialMap[c.id] = c; });
    const currentMap = {};
    courses.forEach(c => { if (c.id) currentMap[c.id] = c; });
    // 추가: 현재에만 있는 id
    for (const id in currentMap) {
        if (!initialMap[id]) {
            summary.push({ type: '추가', course: currentMap[id] });
        }
    }
    // 삭제: 초기상태에만 있는 id (deletedCoursesData에서 최신 데이터 사용)
    for (const id in initialMap) {
        if (!currentMap[id]) {
            // deletedCoursesData에 저장된 최신 데이터가 있으면 사용, 없으면 initialMap 사용
            let courseData = deletedCoursesData[id] || initialMap[id];
            
            // deletedCoursesData에 없으면 추가하고 matrixValues 초기화
            if (!deletedCoursesData[id]) {
                courseData = JSON.parse(JSON.stringify(initialMap[id]));
                // 매트릭스 데이터 확인 및 초기화
                if (matrixData[courseData.id]) {
                    courseData.matrixValues = [...matrixData[courseData.id]];
                } else {
                    courseData.matrixValues = emptyMarks();
                }
                deletedCoursesData[id] = courseData;
                // localStorage에 저장
                localStorage.setItem('deletedCoursesData', JSON.stringify(deletedCoursesData));
            }
            
            summary.push({ type: '삭제', course: courseData });
        }
    }
    // 수정: id가 모두 있는 경우 속성 비교
    for (const id in currentMap) {
        if (initialMap[id]) {
            const before = initialMap[id];
            const after = currentMap[id];
            const fields = ['yearSemester','courseNumber','courseName','credits','category','isRequired','professor','description'];
            const changes = [];
            fields.forEach(field => {
                if ((before[field]||'') !== (after[field]||'')) {
                    changes.push({ field, before: before[field], after: after[field] });
                }
            });
            if (changes.length > 0) {
                summary.push({ type: '수정', course: after, changes });
            }
        }
    }
    
    // 매트릭스 변경사항 추가
    // 현재 courses에 있는 모든 과목의 매트릭스 데이터를 초기 데이터와 비교
    courses.forEach(course => {
        const currentMatrix = matrixData[course.id] || emptyMarks();
        const initialMatrix = initialMatrixData[course.id] || emptyMarks();
        
        const matrixChanges = [];
        for (let i = 0; i < CRITERIA_NAMES.length; i++) {
            if (currentMatrix[i] !== initialMatrix[i]) {
                const criteriaName = performanceCriteria[i];
                const oldValueText = (initialMatrix[i] === 1 || initialMatrix[i] === 2) ? '●' : 
                                    initialMatrix[i] === 0.5 ? '◐' : '없음';
                const newValueText = (currentMatrix[i] === 1 || currentMatrix[i] === 2) ? '●' : 
                                    currentMatrix[i] === 0.5 ? '◐' : '없음';
                
                matrixChanges.push({
                    field: criteriaName,
                    before: oldValueText,
                    after: newValueText,
                    colIndex: i,
                    oldValue: initialMatrix[i],
                    newValue: currentMatrix[i]
                });
            }
        }
        
        if (matrixChanges.length > 0) {
            // 이미 수정으로 등록된 과목인지 확인
            const existingModification = summary.find(item => 
                item.type === '수정' && item.course.id === course.id
            );
            
            if (existingModification) {
                // 기존 수정 항목에 매트릭스 변경사항 추가
                existingModification.matrixChanges = matrixChanges;
            }
            // 매트릭스만 변경된 경우는 따로 표시하지 않음 (확정 후에는 기록 불필요)
        }
    });
    
    // 정렬: 수정 → 추가 → 삭제 순서로 표시
    summary.sort((a, b) => {
        const typeOrder = { '수정': 1, '추가': 2, '삭제': 3 };
        const orderA = typeOrder[a.type] || 999;
        const orderB = typeOrder[b.type] || 999;
        
        if (orderA !== orderB) {
            return orderA - orderB;
        }
        
        // 같은 타입 내에서는 교과목명 알파벳 순
        const nameA = a.course.courseName || '';
        const nameB = b.course.courseName || '';
        return nameA.localeCompare(nameB, 'ko-KR');
    });
    
    return summary;
}

function loadChangeHistory() {
    const saved = localStorage.getItem('changeHistory');
    if (saved) changeHistory = JSON.parse(saved);
}
function saveChangeHistory() {
    localStorage.setItem('changeHistory', JSON.stringify(changeHistory));
}

function addChangeHistory(type, courseName, changes) {
    const entry = {
        timestamp: new Date().toLocaleString('ko-KR'),
        type,
        courseName,
        changes
    };
    changeHistory.unshift(entry); // 최신순
    saveChangeHistory();
    renderChangeHistoryPanel();
}

// 교과목 수정/삭제/추가/이동 함수에 아래와 같이 삽입 예시:
// addChangeHistory('수정', course.courseName, [{field: '학점', before: 2, after: 3}]);

// 변경 이력 패널 토글
function toggleChangeHistoryPanel() {
    const panel = document.getElementById('changeHistoryPanel');
    if (panel.style.display === 'none' || panel.style.display === '') {
        panel.style.display = 'block';
        // 크기조절 자연스럽게: right 고정 해제, left 지정
        panel.style.right = 'auto';
        panel.style.left = 'calc(100vw - 440px)'; // 적당히 오른쪽에 위치
        renderChangeHistoryPanel();
    } else {
        panel.style.display = 'none';
    }
}

// 변경 이력 패널 렌더링
// 변경 이력 창 아래의 확정과 초기화
function showHistoryActions(changed) {
    const box = document.getElementById('changeHistoryActions');
    box.style.display = changed || isEditor && isDraftVersion(currentVersion) ? 'block' : 'none';
    box.querySelector('span').textContent = changed ? '변경사항이 있습니다' : '아직 확정하지 않았습니다';
    document.getElementById('resetChangesBtn').hidden = !changed;
}

function renderChangeHistoryPanel() {
    const panelList = document.getElementById('changeHistoryPanelList');
    if (!panelList) return;
    panelList.classList.remove('comparing');
    if (renderBaselinePanel()) return;
    
    let diffSummary = restoredVersionChangeHistory || getCurrentDiffSummary() || [];
    if (restoredVersionChangeHistory) {
        restoredVersionChangeHistory = null;
    }
    
    // tempMatrixChangeHistory의 임시 매트릭스 수정 항목들을 diffSummary 형식으로 변환하여 추가
    if (tempMatrixChangeHistory && tempMatrixChangeHistory.length > 0) {
        // 과목별로 그룹화
        const groupedByCourse = {};
        tempMatrixChangeHistory.forEach(item => {
            if (!groupedByCourse[item.courseId]) {
                groupedByCourse[item.courseId] = {
                    courseName: item.courseName,
                    courseId: item.courseId,
                    changes: [],
                    timestamp: item.timestamp
                };
            }
            // 해당 과목의 변경사항 추가
            groupedByCourse[item.courseId].changes.push(...item.changes);
            // 가장 최근 타임스탬프 사용
            if (item.timestamp > groupedByCourse[item.courseId].timestamp) {
                groupedByCourse[item.courseId].timestamp = item.timestamp;
            }
        });
        
        // 그룹화된 항목들을 diffSummary에 추가
        Object.values(groupedByCourse).forEach(groupedItem => {
            const course = courses.find(c => c.id === groupedItem.courseId);
            if (course) {
                // 변경사항을 colIndex 기준으로 정렬 (PO 순서대로)
                groupedItem.changes.sort((a, b) => {
                    // colIndex가 있으면 그것으로 정렬
                    if (a.colIndex !== undefined && b.colIndex !== undefined) {
                        return a.colIndex - b.colIndex;
                    }
                    // field 이름으로 정렬 (PO1, PO2, ... PO18)
                    const aNum = parseInt(a.field.replace(/[^0-9]/g, ''));
                    const bNum = parseInt(b.field.replace(/[^0-9]/g, ''));
                    return aNum - bNum;
                });
                
                diffSummary.push({
                    type: '매트릭스 수정 (임시)',
                    course: course,
                    changes: groupedItem.changes,
                    timestamp: groupedItem.timestamp,
                    isTemp: true
                });
            }
        });
    }
    
    // 확정된 매트릭스 수정은 표시하지 않음 (주석 처리)
    // changeHistory의 매트릭스 수정 항목들은 표시하지 않음
    
    const valueChanges = listValueChanges();
    if (!diffSummary.length && !valueChanges.length) {
        panelList.innerHTML = "<li style='text-align:center; color:#888; padding:12px 0;'>변경 이력이 없습니다.</li>";
        // 줄마다 ✓로 다 반영했어도 아직 확정본이 아니면 확정은 남겨 둔다
        showHistoryActions(false);
        return;
    }
    
    // 변경사항이 있으면 확정 버튼 표시
    showHistoryActions(true);
    
    
    const fieldMap = {
        yearSemester: '학년학기',
        courseNumber: '과목번호',
        courseName: '교과목명',
        credits: '학점',
        category: '구분',
        isRequired: '필수여부',
        professor: '담당교수',
        description: '설명',
        '학년학기': '학년학기',
    };
    panelList.innerHTML = diffSummary.map((entry, idx) => {
        let summary = '';
        if (entry.type === '추가') {
            summary = `<b>${entry.course.courseName}</b> 추가 ${entry.course.yearSemester || ''}`;
        } else if (entry.type === '삭제') {
            summary = `<b>${entry.course.courseName}</b> 삭제`;
        } else if (entry.type === '매트릭스 수정 (임시)') {
            summary = `<b>${entry.course.courseName}</b> `;
            summary += entry.changes.map(c => {
                const field = c.field || '';
                const before = (c.before+"").length > 20 ? (c.before+"").slice(0,20)+"..." : c.before;
                const after = (c.after+"").length > 20 ? (c.after+"").slice(0,20)+"..." : c.after;
                return `<span style='color:#ff9800;'>${field}</span>: <span style='color:#888'>${before}</span>→<span style='color:#ff9800;'>${after}</span>`;
            }).join(', ');
        } else if (entry.type === '수정') {
            summary = `<b>${entry.course.courseName}</b> `;
            summary += entry.changes.map(c => {
                const field = fieldMap[c.field] || c.field;
                const before = (c.before+"").length > 12 ? (c.before+"").slice(0,12)+"..." : c.before;
                const after = (c.after+"").length > 12 ? (c.after+"").slice(0,12)+"..." : c.after;
                return `<span style='color:#1976d2;'>${field}</span>: <span style='color:#888'>${before}</span>→<span style='color:#1976d2'>${after}</span>`;
            }).join(', ');
        }
        const displayType = entry.type === '매트릭스 수정 (임시)' ? 'SPC' : entry.type;
        return `<li data-idx='${idx}' data-id="${escapeHtml(entry.course?.id || '')}">
            <span class=\"change-history-type ${entry.type.replace(/[\s()]/g, '-')}\">${displayType}</span>
            <span class=\"change-history-summary\">${summary}</span>
            <button class='change-history-apply-btn' title='이 변경 적용'>&#10003;</button>
            <button class='change-history-delete-btn' title='이 변경 되돌리기'>&times;</button>
        </li>`;
    }).join('');
    
    // X(취소) 버튼 이벤트
    const delBtns = panelList.querySelectorAll('.change-history-delete-btn');
    delBtns.forEach(btn => {
        btn.onclick = function(e) {
            const idx = parseInt(btn.parentElement.getAttribute('data-idx'));
            handleChangeHistoryDelete(diffSummary[idx]);
        };
    });
    // ✔(적용) 버튼 이벤트
    const applyBtns = panelList.querySelectorAll('.change-history-apply-btn');
    applyBtns.forEach(btn => {
        btn.onclick = function(e) {
            const idx = parseInt(btn.parentElement.getAttribute('data-idx'));
            handleChangeHistoryApply(diffSummary[idx]);
        };
    });
    appendValueChanges(panelList, valueChanges);
    joinCourseLines(panelList);
}

// diff 항목 적용(확정) 처리
function handleChangeHistoryApply(entry) {
    if (!requireEditor()) return;
    if (!entry) return;
    const pending = listPendingChanges(entry.course.id);
    
    // 공통가치대응 표의 셀 데이터 보존
    const currentCommonValuesData = collectCommonValuesTableData();
    
    if (entry.type === '수정') {
        // 수정: 해당 교과목의 변경 필드들을 after 값으로 확정
        const course = courses.find(c => c.id === entry.course.id);
        if (course) {
            entry.changes.forEach(c => {
                course[c.field] = c.after;
            });
        }
        
        // initialCourses에서 해당 교과목 찾기
        let initialCourse = initialCourses.find(c => c.id === entry.course.id);
        
        // initialCourses에 없으면 추가
        if (!initialCourse) {
            initialCourse = JSON.parse(JSON.stringify(entry.course));
            initialCourses.push(initialCourse);
        }
        
        // initialCourses의 해당 교과목도 after 값으로 업데이트
        entry.changes.forEach(c => {
            initialCourse[c.field] = c.after;
        });
        
    } else if (entry.type === '추가') {
        // 추가: 해당 교과목을 initialCourses에 추가(확정)
        const exists = initialCourses.find(c => c.id === entry.course.id);
        if (!exists) initialCourses.push(JSON.parse(JSON.stringify(entry.course)));
    } else if (entry.type === '삭제') {
        // 삭제: initialCourses에서 해당 교과목 제거(확정)
        const idx = initialCourses.findIndex(c => c.id === entry.course.id);
        if (idx !== -1) initialCourses.splice(idx, 1);
    } else if (entry.type === '매트릭스 수정 (임시)') {
        // 매트릭스 수정 (임시): 현재 매트릭스 데이터를 초기 데이터로 확정
        if (entry.course && entry.course.courseName) {
            if (!initialMatrixData[entry.course.id]) {
                initialMatrixData[entry.course.id] = emptyMarks();
            }
            // 현재 matrixData의 값을 initialMatrixData로 복사
            if (matrixData[entry.course.id]) {
                initialMatrixData[entry.course.id] = [...matrixData[entry.course.id]];
            }
        }
        // 임시 변경이력에서 해당 항목 제거
        tempMatrixChangeHistory = tempMatrixChangeHistory.filter(item => 
            !(item.courseId === entry.course.id)
        );
    }
    
    // changeHistory 배열은 사용하지 않음 (getCurrentDiffSummary()가 실시간으로 계산)
    recordConfirm(subtractChanges(pending, listPendingChanges(entry.course.id)), true);
    
    // UI 갱신
    commonValuesCellTexts = currentCommonValuesData;
    renderChangeHistoryPanel();
    renderCurriculumTable();
    renderCourses();
    renderMatrix();  // 매트릭스 테이블도 즉시 갱신
    if (document.getElementById('commonValues')?.classList.contains('active')) {
        renderCommonValuesTable();
    }
    updateStats();
    
}

// diff 항목 삭제(되돌리기) 처리
async function handleChangeHistoryDelete(entry) {
    if (!requireEditor()) return;
    if (!entry || !await askUser(`'${entry.course?.courseName || '이 항목'}'의 변경을 되돌리시겠습니까?`, { yes: '되돌리기' })) return;
    
    // 공통가치대응 표의 셀 데이터 보존
    const currentCommonValuesData = collectCommonValuesTableData();
    
    if (entry.type === '수정') {
        // 수정: 해당 교과목의 변경 필드들을 before 값으로 롤백
        const course = courses.find(c => c.id === entry.course.id);
        if (course) {
            entry.changes.forEach(c => {
                course[c.field] = c.before;
            });
        }
    } else if (entry.type === '추가') {
        // 추가: 해당 교과목 삭제
        const idx = courses.findIndex(c => c.id === entry.course.id);
        if (idx !== -1) courses.splice(idx, 1);
    } else if (entry.type === '삭제') {
        // 삭제: 초기 상태의 교과목을 복원
        const orig = initialCourses.find(c => c.id === entry.course.id);
        if (orig) {
            courses.push(JSON.parse(JSON.stringify(orig)));
            // 저장하면서 매트릭스에서 빠진 값도 함께 되살린다
            const values = deletedCoursesData[orig.id]?.matrixValues;
            if (values) matrixData[orig.id] = [...values];
        }
    } else if (entry.type === '매트릭스 수정 (임시)') {
        // 매트릭스 수정 (임시): 해당 변경사항을 초기 값으로 되돌림
        // 한 줄에 한 과목의 바뀐 점이 모두 적혀 있으므로 모두 되돌린다
        const id = entry.course.id, undone = new Set(entry.changes.map(change => change.colIndex));
        if (!matrixData[id]) matrixData[id] = emptyMarks();
        entry.changes.forEach(({ colIndex, oldValue }) => {
            matrixData[id][colIndex] = oldValue;
            if (tempMatrixData[id]) tempMatrixData[id][colIndex] = oldValue;
        });
        
        // 임시 변경이력에서 해당 항목 제거
        tempMatrixChangeHistory = tempMatrixChangeHistory.filter(item => 
            !(item.courseId === id && item.changes.every(change => undone.has(change.colIndex)))
        );
    }
    
    // 공통가치대응 표의 셀 데이터 복원
    commonValuesCellTexts = currentCommonValuesData;
    
    renderChangeHistoryPanel();
    renderCurriculumTable();
    renderCourses();
    renderMatrix();  // 매트릭스 테이블 즉시 갱신
    // 공통가치대응 탭이 활성화된 경우에만 즉시 렌더링
    const commonValuesTab = document.getElementById('commonValues');
    if (commonValuesTab && commonValuesTab.classList.contains('active')) {
        renderCommonValuesTable();
    }
    updateStats();
}

// 모든 변경사항 확정
// name: 이름 창에서 이미 물었을 때('' 이면 날짜와 시각). 확정본을 만들었으면 true
async function confirmAllChanges({ name } = {}) {
    if (!requireEditor()) return;
    if (baselineVersion) setBaselineVersion('');
    if (name === undefined && !await askUser(`지금 모습으로 확정할까요?\n변경 표시가 없는 확정본을 새로 만듭니다.\n\n무엇이 바뀌었는지는 확정본의 변경 이력 아래 '지난 확정 기록'에 남습니다.`, { yes: '확정' })) {
        return;
    }
    const pending = listAllChanges();
    if (autoSaving) await autoSaving;
    // 직접 저장한 기록을 그대로 확정하면 그 기록에 확정본의 이름을 적는다. 따로 기록을 더 만들지 않고, 자동 저장은 확정본이 된다
    const lastRecord = isDraftVersion(currentVersion) && !isPending(currentVersion) && !hasUnsavedChanges() ? currentVersion : null;
    const draftState = captureEditState();
    recordConfirm(pending);
    
    // 매트릭스 변경사항은 changeHistory에 추가하지 않음 (확정 후에는 기록 불필요)
    
    // 현재 상태를 초기 상태로 설정
    initialCourses = JSON.parse(JSON.stringify(courses));
    ensureCourseIds(initialCourses);
    
    // 매트릭스 초기 상태도 현재 상태로 업데이트 (파란점을 검은점으로 변경)
    initialMatrixData = JSON.parse(JSON.stringify(matrixData));
    
    // 디버그: 확정 후 initialMatrixData와 matrixData가 같은지 확인
    window.matrixDebugLogged = false;  // 디버그 플래그 리셋
    console.log('확정 후 initialMatrixData:', initialMatrixData);
    console.log('확정 후 matrixData:', matrixData);
    console.log('두 데이터가 같은가?', JSON.stringify(initialMatrixData) === JSON.stringify(matrixData));
    
    // 임시 매트릭스 변경이력 초기화
    tempMatrixChangeHistory = [];
    
    // 임시 매트릭스 데이터 초기화
    tempMatrixData = {};
    
    // deletedCoursesData도 초기화
    deletedCoursesData = {};
    localStorage.removeItem('deletedCoursesData');
    
    // 모든 UI 요소 즉시 업데이트
    renderChangeHistoryPanel();
    renderCourses();
    
    // 매트릭스 테이블 업데이트
    renderMatrix();
    renderCurriculumTable();
    
    // 파란색 점들을 검은색으로 직접 변경
    setTimeout(() => {
        // 파란색 인라인 스타일을 가진 모든 요소 찾기
        const allMatrixMarks = document.querySelectorAll('.matrix-mark');
        allMatrixMarks.forEach(mark => {
            // 파란색 스타일이 있으면 제거
            if (mark.style.color === 'rgb(0, 123, 255)' || mark.style.color === '#007bff') {
                mark.style.color = '';  // 인라인 스타일 제거
                mark.classList.remove('matrix-mark-new');
                
                // 카테고리별 색상 클래스 확인 및 추가
                const cell = mark.closest('td');
                if (cell) {
                    const cellIndex = Array.from(cell.parentElement.children).indexOf(cell);
                    const colIndex = cellIndex - 5;  // 첫 5개 컬럼 제외
                    
                    let markClass = '';
                    markClass = getMarkClass(colIndex);
                    
                    if (markClass && !mark.classList.contains(markClass)) {
                        mark.classList.add(markClass);
                    }
                }
            }
        });
        
        console.log('파란색 점 제거 완료');
    }, 100);
    
    // 공통가치대응 탭이 활성화된 경우에만 즉시 렌더링
    const commonValuesTab = document.getElementById('commonValues');
    if (commonValuesTab && commonValuesTab.classList.contains('active')) {
        renderCommonValuesTable();
    }
    updateStats();
    
    // 확정 버전을 저장하지 못하면 변경 표시가 있던 모습으로 되돌린다
    nameAsked = name !== undefined;
    const done = await writeVersion(name || makeVersionName('final'), describeChanges(pending), 'final', lastRecord);
    nameAsked = false;
    if (!done) restoreEditState(draftState);
    renderChangeHistoryPanel();
    return done;
}

// 모든 변경사항 초기화 (원래 상태로 되돌리기)
async function resetAllChanges() {
    if (!requireEditor()) return;
    if (baselineVersion) setBaselineVersion('');
    if (!await askUser('모든 변경사항을 초기 상태로 되돌리시겠습니까?\n현재 변경사항은 모두 사라집니다.', { yes: '모두 되돌리기', danger: true })) {
        return;
    }
    
    revertValueChanges(listValueChanges()); // 공통가치와 비교과 배정도
    
    // 공통가치대응 표의 셀 데이터 보존
    const currentCommonValuesData = collectCommonValuesTableData();
    
    // 초기 상태로 복원
    courses = JSON.parse(JSON.stringify(initialCourses));
    ensureCourseIds(courses);
    
    // 매트릭스 데이터도 초기 상태로 복원
    matrixData = JSON.parse(JSON.stringify(initialMatrixData));
    
    // 임시 매트릭스 데이터 초기화
    tempMatrixData = {};
    
    // 임시 매트릭스 변경이력 초기화
    tempMatrixChangeHistory = [];
    
    // 공통가치대응 표의 셀 데이터 복원
    commonValuesCellTexts = currentCommonValuesData;
    
    // 변경이력 초기화
    changeHistory = [];
    saveChangeHistory();
    
    // UI 업데이트
    renderChangeHistoryPanel();
    renderCurriculumTable();
    renderCourses();
    renderMatrix();  // 매트릭스 테이블 즉시 반영
    // 공통가치대응 탭이 활성화된 경우에만 즉시 렌더링
    const commonValuesTab = document.getElementById('commonValues');
    if (commonValuesTab && commonValuesTab.classList.contains('active')) {
        renderCommonValuesTable();
    }
    updateStats();
    
    showToast('모든 변경사항이 초기 상태로 되돌려졌습니다.');
}

// 최근 버전 자동 선택 함수
function selectLatestVersion() {
    if (!versions || Object.keys(versions).length === 0) {
        currentVersion = '기본';
        return;
    }
    
    // 버전 목록에서 최신 버전 찾기
    const versionNames = Object.keys(versions);
    let latestVersion = '기본';
    let latestTimestamp = 0;
    
    versionNames.forEach(versionName => {
        const version = versions[versionName];
        if (version && version.metadata && version.metadata.timestamp && !version.metadata.archived) {
            if (version.metadata.timestamp > latestTimestamp) {
                latestTimestamp = version.metadata.timestamp;
                latestVersion = versionName;
            }
        }
    });
    
    // 최신 버전이 '기본'이 아니고 실제로 존재하는 경우에만 선택
    if (latestVersion !== '기본' && versions[latestVersion]) {
        currentVersion = latestVersion;
    } else {
        currentVersion = '기본';
    }
    
    // localStorage 업데이트
}
