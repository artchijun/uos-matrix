/* 컴퓨터에서 '전체 화면'은 브라우저의 제목 표시줄, 주소창, 탭만 숨긴다. 우리 화면(제목, 탭, 단추, 필터)은 그대로이고 한 화면 맞춤도 이어진다.
   단추를 다시 누르거나 Esc로 돌아온다. 휴대폰 폭이거나 브라우저가 허락하지 않으면 전처럼 표만 창에 채운다. */
(() => {
    const LABELS = '#fullscreen-text, #curriculum-fullscreen-text, #commonValues-fullscreen-text';
    ['toggleFullscreen', 'toggleCurriculumFullscreen', 'toggleCommonValuesFullscreen'].forEach(name => {
        const fillWindow = window[name];
        window[name] = async () => {
            if (document.fullscreenElement) return document.exitFullscreen();
            if (!fitScreen.matches || !document.fullscreenEnabled || document.querySelector('.content.fullscreen-active')) return fillWindow();
            try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (error) { fillWindow(); }
        };
    });
    document.addEventListener('fullscreenchange', () => {
        document.querySelectorAll(LABELS).forEach(e => { e.textContent = document.fullscreenElement ? '전체 화면 끝' : '전체 화면'; });
    });
})();
