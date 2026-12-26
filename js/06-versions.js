
// 이수모형 Excel 내보내기



// ===== 전체 버전 관리 함수들 =====

// 버전 표시 업데이트 함수
function updateVersionDisplay() {
    const versionElement = document.getElementById('currentVersion');
    if (versionElement) {
        versionElement.textContent = currentVersion || '기본';
    }
    
    // 매트릭스 버전 텍스트도 업데이트
    const matrixVersionText = document.getElementById('matrixVersionText');
    if (matrixVersionText) {
        matrixVersionText.textContent = currentVersion || '기본';
    }
    
    console.log('현재 버전:', currentVersion);
}

// 모든 버전 데이터 로드
function loadAllVersions() {
    try {
        // 로컬 스토리지 사용 안 함 - 메모리에 있는 데이터만 사용
        // versions 객체는 이미 Firebase에서 로드되었거나 메모리에 있음
        
        // 버전이 하나도 없으면 기본 버전 생성
        if (!versions || Object.keys(versions).length === 0) {
            versions = {
                '기본': {
                    coursesTab: {
                        courses: [],
                        initialCourses: []
                    },
                    matrixTab: {
                        matrixData: {},
                        matrixTitleText: '수행평가 매트릭스',
                        matrixExtraTableData: {}
                    },
                    curriculumTab: {
                        curriculumCellTexts: {},
                        curriculumTitleText: '건축학전공 교과과정 이수모형 2025'
                    },
                    commonValuesTab: {
                        commonValuesCellTexts: {},
                        commonValuesCopiedBlocks: {},
                        commonValuesTitleText: '공통가치대응 매트릭스'
                    },
                    settings: {
                        designSettings: {},
                        changeHistory: []
                    },
                    metadata: {
                        description: '기본 버전',
                        saveDate: new Date().toISOString(),
                        timestamp: Date.now()
                    }
                }
            };
            currentVersion = '기본';
        }
        
        // Firebase에서 로드되지 않은 경우 최근 버전 자동 선택
        if (!currentVersion || currentVersion === '기본') {
            selectLatestVersion();
        }
        
        // 모든 버전 데이터에 대해 구조 검증 및 복구
        Object.keys(versions).forEach(vName => {
            const v = versions[vName];
            
            // 탭 구조로 변환되지 않은 이전 버전 데이터 처리
            if (!v.coursesTab && !v.matrixTab && !v.curriculumTab && !v.commonValuesTab) {
                versions[vName] = {
                    coursesTab: {
                        courses: v.courses || [],
                        initialCourses: v.initialCourses || []
                    },
                    matrixTab: {
                        matrixData: v.matrixData || {},
                        matrixTitleText: v.matrixTitleText || '',
                        matrixExtraTableData: v.matrixExtraTableData || {}
                    },
                    curriculumTab: {
                        curriculumTitleText: v.curriculumTitleText || '',
                        curriculumCellTexts: v.curriculumCellTexts || {},


                    },
                    commonValuesTab: {
                        commonValuesTitleText: v.commonValuesTitleText || '',
                        commonValuesCellTexts: v.commonValuesCellTexts || {},
                        commonValuesCopiedBlocks: v.commonValuesCopiedBlocks || {}
                    },
                    settings: {
                        designSettings: v.designSettings || {},
                        changeHistory: v.changeHistory || []
                    },
                    metadata: {
                        description: v.description || '',
                        saveDate: v.saveDate || new Date().toISOString(),
                        timestamp: v.timestamp || Date.now()
                    }
                };
            }
            
            // 필요한 속성이 없는 경우 초기화
            if (!versions[vName].coursesTab) versions[vName].coursesTab = {};
            if (!versions[vName].matrixTab) versions[vName].matrixTab = {};
            if (!versions[vName].curriculumTab) versions[vName].curriculumTab = {};
            if (!versions[vName].commonValuesTab) versions[vName].commonValuesTab = {};
            if (!versions[vName].settings) versions[vName].settings = {};
            if (!versions[vName].metadata) versions[vName].metadata = {};
        });
        
        updateCurrentVersionDisplay();
    } catch (error) {
        tellUser('버전 데이터 로드 중 오류가 발생했습니다.');
    }
}

// 현재 버전 표시 업데이트
function updateCurrentVersionDisplay() {
    const versionElement = document.getElementById('currentVersion');
    if (versionElement) {
        versionElement.textContent = currentVersion;
    }
    updateAllVersionLabels();
}

// 전체 데이터를 현재 버전으로 저장
// 버전 저장/내보내기 모달 표시
function saveVersion() {
    if (!requireEditor()) return;
    const modal = document.getElementById('versionSaveModal');
    if (modal) {
        modal.style.display = 'block';
        
        // 현재 날짜/시간을 년월일_시:분:초 형식으로 포맷팅
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const seconds = String(now.getSeconds()).padStart(2, '0');
        
        const defaultName = `${year}${month}${day}_${hours}:${minutes}:${seconds}`;
        
        // 현재 데이터 요약 정보 생성
        let courseCount = Array.isArray(courses) ? courses.length : 0;
        let matrixDataCount = typeof matrixData === 'object' ? Object.keys(matrixData).length : 0;
        let curriculumCellCount = typeof curriculumCellTexts === 'object' ? Object.keys(curriculumCellTexts).length : 0;
        let commonValuesCount = typeof commonValuesCellTexts === 'object' ? Object.keys(commonValuesCellTexts).length : 0;
        
        // 요약 정보 표시
        const summaryElement = document.getElementById('versionSaveSummary');
        if (summaryElement) {
            const formattedDate = `${year}${month}${day}_${hours}:${minutes}:${seconds}`;
            summaryElement.innerHTML = `
                <div class="alert alert-info">
                    <strong>저장할 데이터 요약:</strong><br>
                    - 교과목: ${courseCount}개<br>
                    - 매트릭스 데이터: ${matrixDataCount}개<br>
                    - 이수모형 셀: ${curriculumCellCount}개<br>
                    - 공통가치 셀: ${commonValuesCount}개<br>
                    <small>현재 시간: ${formattedDate}</small>
                </div>
            `;
        }
        
        // 입력 필드 초기화
        document.getElementById('versionNameInput').value = defaultName;
        document.getElementById('versionDescriptionInput').value = '';
        

        
        // 현재 버전 표시
        const currentVersionElement = document.getElementById('currentVersionDisplay');
        if (currentVersionElement) {
            currentVersionElement.textContent = currentVersion;
        }
    }
}

// 버전 저장 모달 닫기
function closeVersionSaveModal() {
    const modal = document.getElementById('versionSaveModal');
    if (modal) {
        modal.style.display = 'none';
    }
}

// 버전 데이터 저장 (임시 저장소에서 실제 저장소로 이동)

async function saveVersionData(event) {
    event.preventDefault();
    if (!requireEditor()) return;


    
    const versionName = document.getElementById('versionNameInput').value.trim();
    const versionDescription = document.getElementById('versionDescriptionInput').value.trim();
    
    const nameError = getVersionNameError(versionName);
    if (nameError) {
        tellUser(nameError);
        return;
    }
    // 이름을 붙여도 '안'이다. 확정본은 확정을 눌렀을 때만 생긴다
    if (await writeVersion(versionName, versionDescription, true, 'draft')) closeVersionSaveModal();
}

/* 저장과 확정
   저장: 기준(initialCourses·initialMatrixData)을 그대로 둔 채 '날짜_시간 수정중' 버전을 새로 만든다. 변경 표시가 남는다.
   확정: 저장하지 않은 수정이 있으면 먼저 수정중 버전으로 남기고, 지금 모습을 새 기준으로 삼아 '날짜_시간 확정' 버전을 따로 만든다.
   어느 쪽도 있던 버전을 덮어쓰지 않는다. metadata.status가 'draft' 또는 'final'이다. */
const VERSION_STATUS = { draft: '수정중', final: '확정' };

function makeVersionName(status) {
    const two = n => String(n).padStart(2, '0');
    for (let time = Date.now(); ; time += 1000) {
        const d = new Date(time);
        const name = `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}_${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())} ${VERSION_STATUS[status]}`;
        if (!versions[name]) return name;
    }
}

// '수정 3 · 추가 1' 처럼 세어 버전 설명에 적는다
function describeChanges(items) {
    return ['수정', '추가', '삭제', '공통가치'].map(type => [type, items.filter(x => x.type === type).length]).filter(([, n]) => n).map(([type, n]) => `${type} ${n}`).join(' · ');
}

async function saveCurrentVersion() {
    if (!requireEditor()) return false;
    if (autoSaving) await autoSaving;
    // '저장 전 작업'이면 그것이 기록이 된다. 다시 고치면 새 '저장 전 작업'이 시작된다
    if (isPending(currentVersion)) {
        return writeVersion(currentVersion, describeChanges(listAllChanges()), false, 'draft');
    }
    if (!hasUnsavedChanges()) {
        showToast('바뀐 내용이 없습니다.');
        return false;
    }
    return writeVersion(makeVersionName('draft'), describeChanges(listAllChanges()), false, 'draft');
}

// 화면의 데이터를 한 버전으로 저장. 성공하면 true
async function writeVersion(...args) {
    if (autoSaving) await autoSaving; // 두 저장이 겹치지 않게. 자동 저장 자신은 아직 적히기 전에 부른다
    pauseUndo();
    const compared = stepCompare ? PREVIOUS_RECORD : baselineVersion; // 다른 버전과 견주는 중이어도 원래 기준으로 저장한다
    leaveBaselineVersion();
    try {
        return await writeVersionData(...args);
    } finally {
        if (compared) setBaselineVersion(compared);
        rebaseUndo();
    }
}

// lastRecord: 이 확정본과 내용이 같은 수정중 기록. 그 기록에 확정본의 이름을 적어 둔다
// auto: 자동 저장. 묻거나 알리는 창을 띄우지 않고, 제 기록을 다시 쓰는 것이라 백업도 남기지 않는다
async function writeVersionData(versionName, versionDescription, isNewName, status, lastRecord, auto) {
    const fail = text => { if (auto) console.warn('자동 저장:', text); else tellUser(text); };
    
    // 다른 사람이 같은 이름으로 먼저 저장했을 수 있으므로 서버 기준으로 확인
    let serverVersionList;
    try {
        if (!isOnline) throw new Error('인터넷 연결이 끊겨 있습니다.');
        serverVersionList = await loadServerVersionList();
        const serverMeta = await loadDataFromFirebase(`versions/${versionName}/metadata`);
        if (serverMeta || serverVersionList.includes(versionName)) {
            const loaded = versions[versionName]?.metadata?.timestamp;
            const changedByOther = !!serverMeta && serverMeta.timestamp !== loaded;
            if (auto && changedByOther) {
                autoConflict = versionName;
                return false;
            }
            if (isNewName) { // 이름을 적어 새로 저장할 때: 있는 버전은 덮어쓰지 않는다
                tellUser(`'${versionName}'은(는) 이미 있는 이름입니다.\n다른 이름을 적어 주세요.`);
                return false;
            }
            const warning = `'${versionName}'은(는) 이 화면을 연 뒤 다른 곳에서 저장되었습니다.\n덮어쓰면 다른 곳에서 고친 내용은 보이지 않게 됩니다.\n\n둘 다 남기려면 취소하고 '새 버전으로 저장'을 누르세요.`;
            if (changedByOther && !await askUser(warning, { yes: '덮어쓰기', danger: true })) return false;
        }
    } catch (error) {
        fail(`저장하지 못했습니다.\n${error.message}\n\n수정한 내용은 화면에 그대로 있습니다.`);
        return false;
    }
    
    try {
        // 임시 저장소의 데이터를 실제 저장소로 이동 (깊은 복사 적용)
        if (tempCourses.length > 0) {
            courses = JSON.parse(JSON.stringify(tempCourses));
            tempCourses = [];
        }
        
        // tempMatrixData 처리 - 비어있어도 현재 matrixData는 유지해야 함
        if (Object.keys(tempMatrixData).length > 0) {
            
            // 매트릭스 제목 변경사항은 버전 데이터에만 저장됨
            
            // tempMatrixData에서 제목 관련 속성들을 제외한 실제 matrixData만 추출
            const actualMatrixData = { ...tempMatrixData };
            delete actualMatrixData._titleChanged;
            delete actualMatrixData._oldTitle;
            delete actualMatrixData._newTitle;
            
            // 기존 matrixData와 병합 (tempMatrixData가 우선)
            matrixData = { ...matrixData, ...actualMatrixData };
            
            // --- 필터링 추가: courses에 없는 과목은 제외 ---
            const validIds = new Set(courses.map(c => c.id));
            Object.keys(matrixData).forEach(name => {
                if (!validIds.has(name)) {
                    delete matrixData[name];
                }
            });
            
            tempMatrixData = {};
        } else {
            // tempMatrixData가 비어있어도 현재 matrixData는 그대로 유지
            // courses에 있는 과목만 필터링
            const validIds = new Set(courses.map(c => c.id));
            const filteredMatrixData = {};
            Object.keys(matrixData).forEach(name => {
                if (validIds.has(name)) {
                    filteredMatrixData[name] = matrixData[name];
                }
            });
            matrixData = filteredMatrixData;
        }
        
        if (Object.keys(tempCurriculumCellTexts).length > 0) {
            // 이수모형 제목 변경사항은 버전 데이터에만 저장됨
            
            // tempCurriculumCellTexts에서 제목 관련 속성들을 제외한 실제 데이터만 추출
            const actualCurriculumData = { ...tempCurriculumCellTexts };
            delete actualCurriculumData._titleChanged;
            delete actualCurriculumData._oldTitle;
            delete actualCurriculumData._newTitle;
            
            // 임시 저장소와 현재 표 데이터를 병합
            const currentCurriculumData = collectCurriculumTableData();
            curriculumCellTexts = { ...currentCurriculumData, ...actualCurriculumData };
            tempCurriculumCellTexts = {};
        } else {
            // 임시 저장소에 데이터가 없으면 현재 표의 모든 셀 내용을 수집
            curriculumCellTexts = collectCurriculumTableData();
        }
        
        if (Object.keys(tempCommonValuesCellTexts).length > 0) {
            
            // 공통가치대응 제목 변경사항은 버전 데이터에만 저장됨
            
            // tempCommonValuesCellTexts에서 제목 관련 속성들을 제외한 실제 데이터만 추출
            const actualCommonValuesData = { ...tempCommonValuesCellTexts };
            delete actualCommonValuesData._titleChanged;
            delete actualCommonValuesData._oldTitle;
            delete actualCommonValuesData._newTitle;
            
            // 임시 저장소와 현재 표 데이터를 병합 (2차원 구조만 유지)
            const currentCommonValuesData = collectCommonValuesTableData();
            
            // 1차원 key 제거하고 2차원 구조만 유지
            const cleanedTempData = {};
            Object.entries(actualCommonValuesData).forEach(([key, value]) => {
                if (key.includes('-cell-') && key.includes('-value')) {
                    // 1차원 key는 무시 (예: "commonValues-cell-설계-value1")
                } else if (typeof value === 'object' && value !== null) {
                    // 2차원 구조는 유지 (예: {"설계": {"value1": "a"}})
                    cleanedTempData[key] = value;
                }
            });
            
            commonValuesCellTexts = { ...currentCommonValuesData, ...cleanedTempData };
            tempCommonValuesCellTexts = {};
        } else {
            // 임시 저장소에 데이터가 없으면 현재 표의 모든 셀 내용을 수집
            commonValuesCellTexts = collectCommonValuesTableData();
        }
        
        // 매트릭스 하부 표 데이터 처리
        if (Object.keys(tempMatrixExtraTableData).length > 0) {
            // 임시 저장소와 현재 표 데이터를 병합
            const currentTableData = collectMatrixExtraTableData();
            matrixExtraTableData = { ...currentTableData, ...tempMatrixExtraTableData };
            tempMatrixExtraTableData = {};
        } else {
            // 임시 저장소에 데이터가 없으면 현재 표의 모든 셀 내용을 수집
            matrixExtraTableData = collectMatrixExtraTableData();
        }
        
        // 깊은 복사를 통해 현재 상태의 독립적인 복사본 생성
    const versionData = {
            coursesTab: {
                courses: Array.isArray(courses) ? JSON.parse(JSON.stringify(courses)) : [],
                initialCourses: Array.isArray(initialCourses) ? JSON.parse(JSON.stringify(initialCourses)) : [],
                deletedCoursesData: typeof deletedCoursesData === 'object' ? JSON.parse(JSON.stringify(deletedCoursesData)) : {}
            },
            matrixTab: {
                criteriaSet,
                matrixData: typeof matrixData === 'object' ? JSON.parse(JSON.stringify(matrixData)) : {},
                initialMatrixData: typeof initialMatrixData === 'object' ? JSON.parse(JSON.stringify(initialMatrixData)) : {},
        matrixTitleText: tempMatrixData._newTitle || versions[currentVersion]?.matrixTab?.matrixTitleText || '수행평가 매트릭스',
                matrixExtraTableData: typeof matrixExtraTableData === 'object' ? 
                    JSON.parse(JSON.stringify(matrixExtraTableData)) : {}
            },
            curriculumTab: {
                curriculumCellTexts: typeof curriculumCellTexts === 'object' ? 
                    JSON.parse(JSON.stringify(curriculumCellTexts)) : {},
                curriculumTitleText: tempCurriculumCellTexts._newTitle || versions[currentVersion]?.curriculumTab?.curriculumTitleText || '건축학전공 교과과정 이수모형'
            },
            commonValuesTab: {
                commonValuesCellTexts: typeof commonValuesCellTexts === 'object' ? 
                    JSON.parse(JSON.stringify(commonValuesCellTexts)) : {},
                commonValuesCopiedBlocks: typeof commonValuesCopiedBlocks === 'object' ? 
                    JSON.parse(JSON.stringify(commonValuesCopiedBlocks)) : {},
                extracurricularTexts: typeof extracurricularTexts === 'object' ? 
                    JSON.parse(JSON.stringify(extracurricularTexts)) : {},
                extracurricularBlocks: typeof extracurricularBlocks === 'object' ? 
                    JSON.parse(JSON.stringify(extracurricularBlocks)) : {},
                extracurricularMergedTexts: Array.isArray(extracurricularMergedTexts) ? 
                    JSON.parse(JSON.stringify(extracurricularMergedTexts)) : [],
                commonValuesTitleText: tempCommonValuesCellTexts._newTitle || versions[currentVersion]?.commonValuesTab?.commonValuesTitleText || '공통가치대응'
            },
            settings: {
                designSettings: typeof designSettings === 'object' ? 
                    JSON.parse(JSON.stringify(designSettings)) : {},
                changeHistory: Array.isArray(changeHistory) ? 
                    JSON.parse(JSON.stringify(changeHistory)) : [],
                confirmLog: JSON.parse(JSON.stringify(confirmLog)),
                tempMatrixChangeHistory: Array.isArray(tempMatrixChangeHistory) ? 
                    JSON.parse(JSON.stringify(tempMatrixChangeHistory)) : []
            },
            metadata: {
        description: versionDescription,
        saveDate: new Date().toISOString(),
                timestamp: Date.now(),
                savedBy: getEditorName() || null,
                ...(status ? { status } : {}),
                ...(status === 'draft' && getStartVersion(versionName) ? { startedFrom: getStartVersion(versionName) } : {}),
                ...(auto ? { auto: true } : {})
            }
        };
        
        // 서버 저장이 확인된 뒤에만 화면 상태를 바꾼다
        const savedVersion = JSON.parse(JSON.stringify(versionData)), savedKey = takeDataSnapshot();
        // '저장 전 작업'을 이름 붙여 저장하면 그것이 새 이름으로 옮겨 간 것이다
        const absorbed = status === 'draft' && !auto && versionName !== currentVersion && isPending(currentVersion) ? currentVersion : null;
        const newList = (serverVersionList.includes(versionName) ? serverVersionList : [...serverVersionList, versionName]).filter(name => name !== absorbed);
        try {
            await updateFirebase({
                ...(auto ? {} : await getBackupChanges(versionName, 'overwrite')),
                [`versions/${versionName}`]: savedVersion,
                ...(lastRecord ? { [`versions/${lastRecord}/metadata/confirmedAs`]: versionName, [`versions/${lastRecord}/metadata/auto`]: null } : {}),
                ...(absorbed ? { [`versions/${absorbed}`]: null } : {}),
                versionList: newList,
                currentVersion: versionName
            });
        } catch (error) {
            fail(`저장하지 못했습니다.\n${error.message}\n\n수정한 내용은 화면에 그대로 있습니다.`);
            return false;
        }
        const editedMeanwhile = takeDataSnapshot() !== savedKey; // 서버에 쓰는 사이에 또 고쳤으면 아직 저장 안 한 것으로 둔다
        if (versionName !== currentVersion) putBackTitles();
        versions[versionName] = savedVersion;
        if (versions[lastRecord]) {
            versions[lastRecord].metadata.confirmedAs = versionName;
            delete versions[lastRecord].metadata.auto;
        }
        if (absorbed) delete versions[absorbed];
        currentVersion = versionName;
        if (!isDraftVersion(versionName)) startFromHere(versionName); // 여기서부터 고치는 것은 이 버전에서 시작한다
        
        // UI 업데이트
        renderCourses();
        renderMatrix();
        renderCurriculumTable();
        // 셀 편집 중이 아닐 때만 테이블 렌더링
        if (!isCommonValuesCellEditing) {
            renderCommonValuesTable();
        }
        renderMatrixExtraTable();
        updateStats();
    updateCurrentVersionDisplay();
        renderVersionList();
        updateVersionNavigationButtons();
        renderChangeHistoryPanel();  // 변경이력 패널도 업데이트
    
    // 기준(initialMatrixData)은 확정할 때만 바뀐다. 저장해도 바뀐 점의 표시는 남는다
    const toFix = countCheckItems(getPlanChecks(), 'fix');
    if (!auto) showToast(`'${versionName}' 버전이 저장되었습니다.${toFix ? `\n고칠 것 ${toFix}건은 분석 및 통계에서 볼 수 있습니다.` : ''}`);
    if (editedMeanwhile) savedDataSnapshot = savedKey; else markDataSaved();
        
    } catch (error) {
        console.error('버전 저장 오류:', error);
        fail(`버전 저장 중 오류가 발생했습니다.\n${error.message}`);
        return false;
    }
    
    return true;
}

// 전체 데이터를 현재 버전으로 저장 (임시 저장소에서 실제 저장소로 이동)

// 버전 복원 (임시 저장소 초기화 포함)
async function restoreVersion(versionName) {
    if (!await askToSave(`저장하지 않고 '${versionName}' 버전을 열면 사라집니다.`)) {
        return;
    }
    
    // 원본 데이터를 수정하지 않기 위해 깊은 복사
    let versionData;
    try {
        versionData = JSON.parse(JSON.stringify(versions[versionName]));
    } catch (parseError) {
        console.error('버전 데이터 파싱 오류:', parseError);
        tellUser('버전 데이터를 파싱하는 중 오류가 발생했습니다.');
        return;
    }
    
    if (!versionData) {
        tellUser('버전 데이터를 찾을 수 없습니다.');
        return;
    }
    
    try {
        // 버전 복원 플래그 설정
        window.isRestoringVersion = true;
        
        // 임시 저장소 초기화
        clearTempStorage();
        forgetBaselineVersion();
        
        // 1. 교과목 관리 탭 데이터 복원 (깊은 복사 적용)
        if (versionData.coursesTab) {
            courses = Array.isArray(versionData.coursesTab.courses) ? 
                JSON.parse(JSON.stringify(versionData.coursesTab.courses)) : [];
                
            initialCourses = Array.isArray(versionData.coursesTab.initialCourses) ? 
                JSON.parse(JSON.stringify(versionData.coursesTab.initialCourses)) : 
                JSON.parse(JSON.stringify(courses));
                
            // 삭제된 과목 데이터 복원
            deletedCoursesData = versionData.coursesTab.deletedCoursesData ? 
                JSON.parse(JSON.stringify(versionData.coursesTab.deletedCoursesData)) : {};
            
            // localStorage에도 저장
            if (Object.keys(deletedCoursesData).length > 0) {
                localStorage.setItem('deletedCoursesData', JSON.stringify(deletedCoursesData));
            } else {
                localStorage.removeItem('deletedCoursesData');
            }
                
            ensureCourseIds(courses);
        ensureCourseIds(initialCourses);
        }
        
        // 2. 수행평가 매트릭스 탭 데이터 복원 (깊은 복사 적용)
        useCriteria(versionData.matrixTab?.criteriaSet);
        if (versionData.matrixTab) {
            matrixData = versionData.matrixTab.matrixData ? 
                JSON.parse(JSON.stringify(versionData.matrixTab.matrixData)) : {};
            
            // 저장된 initialMatrixData가 있으면 복원, 없으면 현재 matrixData로 설정
            if (versionData.matrixTab.initialMatrixData) {
                initialMatrixData = JSON.parse(JSON.stringify(versionData.matrixTab.initialMatrixData));
            } else {
                // 이전 버전 호환성: initialMatrixData가 없으면 현재 데이터로 설정
                initialMatrixData = JSON.parse(JSON.stringify(matrixData));
            }
                
            // 제목은 버전 데이터에서 직접 사용됨 - localStorage 사용 안 함
            
            // matrixExtraTableData 복원 (null 체크 추가)
            if (versionData.matrixTab.matrixExtraTableData) {
                matrixExtraTableData = JSON.parse(JSON.stringify(versionData.matrixTab.matrixExtraTableData));
        } else {
                matrixExtraTableData = {};
            }
        }
        
        matrixData = keyMatrixById(matrixData, courses, initialCourses);
        initialMatrixData = keyMatrixById(initialMatrixData, initialCourses, courses);
        
        // 3. 이수모형 탭 데이터 복원 (깊은 복사 적용)
        if (versionData.curriculumTab) {
            curriculumCellTexts = versionData.curriculumTab.curriculumCellTexts ? 
                JSON.parse(JSON.stringify(versionData.curriculumTab.curriculumCellTexts)) : {};
                
                
            // 제목은 버전 데이터에서 직접 사용됨 - localStorage 사용 안 함
        }
        
        // 4. 공통가치대응 탭 데이터 복원 (깊은 복사 적용)



        if (versionData.commonValuesTab) {
            let raw = versionData.commonValuesTab.commonValuesCellTexts
                ? JSON.parse(JSON.stringify(versionData.commonValuesTab.commonValuesCellTexts))
                : {};
        
            // 변환: 1차원 key → 2차원 구조
            const converted = {};
            Object.entries(raw).forEach(([key, value]) => {
                const match = key.match(/^commonValues-cell-([^\\-]+)-value([123])$/);
                if (match) {
                    const subject = match[1];
                    const vkey = 'value' + match[2];
                    if (!converted[subject]) converted[subject] = {};
                    converted[subject][vkey] = value;
                }
            });
            commonValuesCellTexts = Object.keys(converted).length > 0 ? converted : raw;
            
            // 공통가치대응 노드 그룹 속성 데이터 복원
            if (versionData.commonValuesTab.commonValuesCopiedBlocks) {
                commonValuesCopiedBlocks = JSON.parse(JSON.stringify(versionData.commonValuesTab.commonValuesCopiedBlocks));
            } else {
                // 기존 구조 호환성을 위해 빈 객체로 초기화
                commonValuesCopiedBlocks = {};
            }
            
            // 비교과 데이터 복원
            if (versionData.commonValuesTab.extracurricularTexts) {
                extracurricularTexts = JSON.parse(JSON.stringify(versionData.commonValuesTab.extracurricularTexts));
            } else {
                extracurricularTexts = { value1: [], value2: [], value3: [] };
            }
            
            if (versionData.commonValuesTab.extracurricularBlocks) {
                extracurricularBlocks = JSON.parse(JSON.stringify(versionData.commonValuesTab.extracurricularBlocks));
            } else {
                extracurricularBlocks = { value1: [], value2: [], value3: [] };
            }
            
            if (versionData.commonValuesTab.extracurricularMergedTexts) {
                extracurricularMergedTexts = JSON.parse(JSON.stringify(versionData.commonValuesTab.extracurricularMergedTexts));
            } else {
                extracurricularMergedTexts = [];
            }
            dropBlockTexts();
        
            // 제목은 버전 데이터에서 직접 사용됨 - localStorage 사용 안 함
        }
        
        // 공통 설정 복원 (깊은 복사 적용)
        if (versionData.settings) {
            designSettings = versionData.settings.designSettings ? 
                JSON.parse(JSON.stringify(versionData.settings.designSettings)) : {};
            // 변경이력 복원 추가
            changeHistory = versionData.settings.changeHistory || [];
            setConfirmLog(versionData.settings.confirmLog);
            // 임시 매트릭스 변경이력 복원
            tempMatrixChangeHistory = versionData.settings.tempMatrixChangeHistory || [];
        } else {
            // 기존 구조 호환성
            designSettings = versionData.designSettings || designSettings;
            // 변경이력 복원 추가 (레거시)
            changeHistory = versionData.changeHistory || [];
        }
        
        // 현재 버전 업데이트
        currentVersion = versionName;
        startFromHere(versionName);
        
        // 제목들을 즉시 업데이트
        const matrixTitle = document.getElementById('matrixTitle');
        if (matrixTitle && versionData.matrixTab?.matrixTitleText) {
            matrixTitle.textContent = versionData.matrixTab.matrixTitleText;
        }
        
        const curriculumTitle = document.getElementById('curriculumTitle');
        if (curriculumTitle && versionData.curriculumTab?.curriculumTitleText) {
            curriculumTitle.textContent = versionData.curriculumTab.curriculumTitleText;
        }
        
        const commonValuesTitle = document.getElementById('commonValuesTitle');
        if (commonValuesTitle && versionData.commonValuesTab?.commonValuesTitleText) {
            commonValuesTitle.textContent = versionData.commonValuesTab.commonValuesTitleText;
        }
            
        // 모든 탭 렌더링
        renderCourses();
        renderMatrix();
        renderCurriculumTable();
        renderMatrixExtraTable();
        
        // 공통가치대응 테이블 강제 렌더링 (복원 시에는 편집 상태 무시)
        window.isRestoringVersion = true;
        const originalIsCommonValuesCellEditing = isCommonValuesCellEditing;
        isCommonValuesCellEditing = false;
        renderCommonValuesTable();
        isCommonValuesCellEditing = originalIsCommonValuesCellEditing;
        window.isRestoringVersion = false;
        updateStats();
        drawChart();
        drawSubjectTypeChart();
        renderChangeHistoryPanel();
        updateAllVersionLabels();
        updateCurrentVersionDisplay();
        
        showToast(`'${versionName}' 버전을 열었습니다.`);
        
        // 현재 활성화된 탭 유지 (탭 전환 제거)
        // 현재 탭에 시각적 피드백만 추가
        const activeTab = document.querySelector('.tab.active');
        if (activeTab) {
            // 하이라이트 효과 추가
            activeTab.style.animation = 'restoreHighlight 2s ease-in-out';
            setTimeout(() => {
                activeTab.style.animation = '';
            }, 2000);
        }
        
        // 버전 네비게이션 버튼 상태 업데이트
        updateVersionNavigationButtons();
        
        // 버전 관리 모달이 열려있다면 닫기
        const versionManagerModal = document.getElementById('versionManagerModal');
        if (versionManagerModal && versionManagerModal.style.display === 'block') {
            closeVersionManager();
        }
        
        markDataSaved();
        resetUndo();
        followPreviousRecord();
    } catch (e) {
        console.error('버전 복원 오류:', e);
        tellUser(`버전 복원 중 오류가 발생했습니다.\n\n오류 내용: ${e.message}`);
    }
}

// 버전 삭제
async function deleteVersion(versionName) {
    if (!requireEditor()) return;
    if (!await askUser(`'${versionName}' 버전을 삭제하시겠습니까?\n버전 관리 창 아래 '지운 버전'에서 되살릴 수 있습니다.`, { yes: '삭제', danger: true })) {
        return;
    }
    if (await removeVersion(versionName)) showToast(`'${versionName}' 버전이 삭제되었습니다.`);
}

// 묻지 않고 지운다. next: 보고 있던 버전이면 그다음에 열 버전. 지운 내용은 '지운 버전'에 남는다
async function removeVersion(versionName, next) {
    // 서버에서 먼저 지우고, 성공했을 때만 화면에서도 지운다
    try {
        const serverVersionList = await loadServerVersionList();
        await updateFirebase({
            ...await getBackupChanges(versionName, 'remove'),
            [`versions/${versionName}`]: null,
            versionList: serverVersionList.filter(name => name !== versionName)
        });
    } catch (error) {
        tellUser(`버전을 삭제하지 못했습니다.\n${error.message}`);
        return false;
    }
    delete versions[versionName];
    
    // 보고 있던 버전을 지웠으면 목록 맨 위 버전을 연다
    if (currentVersion === versionName) {
        currentVersion = (versions[next] && next) || getVisibleVersionOrder()[0] || getVersionOrder()[0] || '기본';
        if (versions[currentVersion]) {
            markDataSaved();
            restoreVersion(currentVersion);
        }
        updateCurrentVersionDisplay();
    }
    
    renderVersionList();
    updateVersionNavigationButtons();
    return true;
}



// 버전명 라벨 동기화 함수
function updateAllVersionLabels() {
    const version = currentVersion || '기본';
    const matrixLabel = document.getElementById('matrixVersionText');
    const curriculumLabel = document.getElementById('curriculumVersionText');
    const commonValuesLabel = document.getElementById('commonValuesVersionText');
    if (matrixLabel) matrixLabel.textContent = version;
    if (curriculumLabel) curriculumLabel.textContent = version;
    if (commonValuesLabel) commonValuesLabel.textContent = version;
}

// 복원 후 새로고침 시 restoredVersionChangeHistory를 null로 초기화
window.addEventListener('DOMContentLoaded', function() {
    const stored = localStorage.getItem('restoredVersionChangeHistory');
    if (stored) {
        try {
            restoredVersionChangeHistory = JSON.parse(stored);
        } catch(e) {
            restoredVersionChangeHistory = null;
        }
        // 한 번 읽으면 바로 삭제(1회성)
        localStorage.removeItem('restoredVersionChangeHistory');
    } else {
        restoredVersionChangeHistory = null;
    }
    
    // 창 크기 변경 시 차트 리사이즈
    window.addEventListener('resize', function() {
        setTimeout(() => {
            drawChart();
            drawSubjectTypeChart();
        }, 100);
    });
    
    // 초기 차트 그리기
    setTimeout(() => {
        drawChart();
        drawSubjectTypeChart();
    }, 100);
    
    // 버전 라벨 업데이트
    setTimeout(() => {
        updateAllVersionLabels();
    }, 200);
});
