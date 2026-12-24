/* '전체 화면'을 누르면 브라우저의 제목 표시줄, 주소창, 탭까지 숨긴다. '화면 축소'나 Esc로 함께 돌아온다.
   브라우저가 허락하지 않으면 전처럼 창 안에서만 크게 보인다. */
(() => {
    const isOn = () => !!document.querySelector('.content.fullscreen-active');
    const quiet = promise => promise?.catch?.(() => {}); // 거절되어도 창 안의 전체 화면은 그대로 쓴다
    async function follow() {
        if (isOn() && !document.fullscreenElement) {
            await quiet(document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }));
            if (!isOn()) follow(); // 바뀌는 사이에 이미 나갔다
        } else if (!isOn() && document.fullscreenElement) quiet(document.exitFullscreen());
    }
    ['toggleFullscreen', 'toggleCurriculumFullscreen', 'toggleCommonValuesFullscreen'].forEach(name => {
        const toggle = window[name];
        window[name] = () => { toggle(); follow(); };
    });
    // 브라우저가 Esc를 먼저 받아 전체 화면을 끝냈을 때 화면도 원래대로
    document.addEventListener('fullscreenchange', () => {
        if (document.fullscreenElement) return;
        const tab = document.querySelector('.content.fullscreen-active')?.id;
        if (tab) window[{ matrix: 'toggleFullscreen', curriculum: 'toggleCurriculumFullscreen', commonValues: 'toggleCommonValuesFullscreen' }[tab]]();
    });
})();
