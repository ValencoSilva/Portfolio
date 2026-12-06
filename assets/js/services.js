/* Project discovery and casual records. API failures keep the static portfolio usable. */
(() => {
    'use strict';
    const lang = () => document.documentElement.lang.split('-')[0];
    const text = (key, values = {}) => Object.entries(values).reduce((s,[name,value]) => s.replace(`{${name}}`, value), (window.PortfolioLocales[lang()] || window.PortfolioLocales.en)[key]);
    const config = window.PortfolioServiceConfig || {};
    const base = (config.apiBase || '').replace(/\/$/,'');
    const enabled = Boolean(base) || /^https?:$/.test(location.protocol);
    async function request(path, options = {}) {
        if (!enabled) throw new Error('offline');
        const timeout = AbortSignal.timeout(12000);
        const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
        const response = await fetch(base + '/api/' + path, { ...options, headers: { 'Content-Type':'application/json' }, signal });
        if (!response.ok) throw new Error('service');
        return response.json();
    }
    const post = (path, data, options) => request(path, { method:'POST', body:JSON.stringify(data), ...options });
    let status = { database:false, ai:'unavailable' };
    const ready = request('status').then(value => { status=value; return value; }).catch(() => status);

    const form = document.getElementById('projectSearch');
    const collection = document.querySelector('[data-project-collection]');
    const query = document.getElementById('projectQuery');
    const grid = document.getElementById('projectResultGrid');
    const results = document.getElementById('projectSearchResults');
    const clear = document.getElementById('searchClear');
    const mode = document.getElementById('searchMode');
    const message = document.getElementById('searchStatus');
    let controller, searchVersion=0, searchState=null;
    const originals = new Map([...collection.querySelectorAll('[data-project-id]')].map(card => [card.dataset.projectId,card]));
    function renderSearch() {
        mode.textContent = text(searchState?.mode === 'semantic' || (!searchState && status.ai === 'ready') ? 'search_ai' : 'search_local');
        if (!searchState) { message.textContent=''; return; }
        message.textContent = searchState.loading ? text('search_loading') : searchState.results.length ? text('search_results',{count:searchState.results.length}) + (searchState.fallback ? ' · '+text('search_fallback') : '') : text('search_empty');
    }
    function resetSearch() {
        searchVersion++; controller?.abort(); searchState=null;
        query.value=''; clear.hidden=true; results.hidden=true;
        collection.classList.remove('is-searching'); grid.replaceChildren(); renderSearch();
    }
    async function search(event) {
        event?.preventDefault();
        const value = query.value.trim();
        if (!value) return resetSearch();
        const version=++searchVersion; controller?.abort(); controller=new AbortController();
        searchState={loading:true,results:[]}; renderSearch(); clear.hidden=false;
        let response;
        try {
            response=await post('search',{query:value,language:lang()},{signal:controller.signal});
        } catch(error) {
            if (version !== searchVersion) return;
            response={mode:'keywords',fallback:true,results:window.PortfolioSearch.search(window.PortfolioProjects,value)};
        }
        if (version !== searchVersion) return;
        const matches=response.results.filter(item=>originals.has(item.id));
        searchState={...response,results:matches,loading:false};
        grid.replaceChildren(...matches.map(item => {
            const card=originals.get(item.id).cloneNode(true);
            card.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
            return card;
        }));
        results.hidden=false; collection.classList.add('is-searching'); renderSearch();
    }
    form.hidden=false;
    form.addEventListener('submit',search);
    clear.addEventListener('click',()=>{resetSearch();query.focus();});
    query.addEventListener('input',()=>{if(!query.value.trim())resetSearch();});
    form.querySelectorAll('[data-search-prompt]').forEach(button=>button.addEventListener('click',()=>{query.value=text(button.dataset.searchPrompt);search();}));
    ready.then(renderSearch);

    const ranking=document.getElementById('arcadeRanking');
    const selector=document.getElementById('rankGame');
    const nickname=document.getElementById('rankNickname');
    const rows=document.getElementById('rankRows');
    const listStatus=document.getElementById('rankListStatus');
    const resultStatus=document.getElementById('rankResultStatus');
    const save=document.getElementById('rankSave');
    const runs=new Map(), completed=new Map();
    let listVersion=0, entries=[], listKey='rank_loading', resultKey=null, saving=false;
    try { nickname.value=localStorage.getItem('arcade-nickname') || ''; } catch { /* Optional. */ }
    function scoreLabel(game, score) {
        if (game==='dodge') return new Intl.NumberFormat(lang(),{minimumFractionDigits:1,maximumFractionDigits:1}).format(score)+' s';
        if (game==='pong') return `${Math.floor(score/100)}–${5-score%100}`;
        return String(score);
    }
    function renderRanking() {
        const gameName=document.getElementById('rankGameName');
        if(gameName)gameName.textContent=selector.selectedOptions[0].textContent;
        const empty=document.getElementById('rankEmpty'), table=document.getElementById('rankTable');
        if(empty)empty.hidden=entries.length>0;
        if(table)table.hidden=entries.length===0;
        listStatus.textContent=listKey ? text(listKey) : '';
        const current=completed.get(selector.value);
        const submission=document.getElementById('rankSubmission');
        if(submission && current && !current.saved)submission.open=true;
        resultStatus.textContent=text(resultKey || (!status.database?'rank_offline':current&&!current.saved?'rank_ready':'rank_wait'), {score:current?scoreLabel(selector.value,current.score):''});
        save.disabled=!status.database || !current || current.saved || saving;
        rows.replaceChildren(...entries.map((entry,index)=>{
            const row=document.createElement('tr');
            for(const value of [index+1,entry.nickname,scoreLabel(selector.value,entry.score),new Intl.DateTimeFormat(lang(),{day:'2-digit',month:'short'}).format(new Date(entry.created))]) {
                const cell=document.createElement('td');cell.textContent=value;row.append(cell);
            }
            return row;
        }));
    }
    async function loadRanking() {
        const version=++listVersion; entries=[]; listKey='rank_loading'; renderRanking();
        await ready;
        try {
            if (!status.database) throw new Error('offline');
            const response=await request('leaderboard?game='+encodeURIComponent(selector.value));
            if(version!==listVersion)return;
            entries=response.entries; listKey=entries.length?null:'rank_empty';
        } catch { if(version!==listVersion)return; listKey='rank_offline'; }
        renderRanking();
    }
    document.addEventListener('portfolio:gamestart',event=>{
        const {game,runId}=event.detail;
        if(runs.size>30)runs.delete(runs.keys().next().value);
        runs.set(runId,ready.then(()=>status.database?post('runs',{game}):null).catch(()=>null));
    });
    document.addEventListener('portfolio:gameend',event=>{
        const {game,runId,score}=event.detail;
        completed.set(game,{runId,score,saved:false}); selector.value=game; resultKey=null;
        loadRanking();
    });
    document.getElementById('rankForm').addEventListener('submit',async event=>{
        event.preventDefault();
        const current=completed.get(selector.value);
        if(!current||current.saved||saving||!status.database)return;
        const name=nickname.value.trim();
        if(!/^[\p{L}\p{N}_ -]{2,20}$/u.test(name)){resultKey='rank_invalid';return renderRanking();}
        saving=true;resultKey='rank_saving';renderRanking();
        try {
            const run=await runs.get(current.runId);
            if(!run)throw new Error('run');
            await post('scores',{token:run.token,nickname:name,score:current.score});
            current.saved=true;resultKey='rank_saved';
            try{localStorage.setItem('arcade-nickname',name);}catch{/* Optional. */}
            await loadRanking();
        }catch{resultKey='rank_error';}
        saving=false;renderRanking();
    });
    selector.addEventListener('change',()=>{resultKey=null;loadRanking();});
    document.addEventListener('portfolio:arcadeselect',event=>{
        if(selector.value===event.detail.game)return;
        selector.value=event.detail.game;resultKey=null;
        const submission=document.getElementById('rankSubmission');
        if(submission)submission.open=false;
        loadRanking();
    });
    document.getElementById('rankRefresh').addEventListener('click',loadRanking);
    document.addEventListener('portfolio:languagechange',()=>{renderSearch();renderRanking();});
    ranking.hidden=false;loadRanking();
})();
