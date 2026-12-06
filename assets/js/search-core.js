/* Honest keyword fallback when the semantic service is offline. Shared with Node. */
(() => {
    const normalize = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    const stop = new Set('quero ver quero mostrar projeto projetos algo com de da do em e que um uma para sobre mostrar me the show projects project with about i want a an and of in un una los las con quiero ver proyecto proyectos'.split(' '));
    const groups = [
        ['redes','rede','network','networking','sockets','tcp','udp','servidor','server','chat'],
        ['inteligencia','artificial','ia','ai','intelligence','bot','bots','robo','robocode'],
        ['gameplay','jogabilidade','mecanicas','mechanics','jugabilidad'],
        ['interface','interfaces','menus','ui','ux','figma','design'],
        ['renderizacao','rendering','renderizado','voxel','voxels','vulkan','graficos'],
        ['multiplayer','multijogador','multijugador'],
    ];
    function search(projects, query) {
        const words = normalize(query).match(/c\+\+|c#|\.net|[\p{L}\p{N}]+/gu) || [];
        const tokens = [...new Set(words.filter(t => !stop.has(t)))];
        if (!tokens.length) return [];
        return projects.map(p => {
            const text = normalize([p.tags.join(' '), ...['en','pt','es'].map(l => p[l].title+' '+p[l].description)].join(' '));
            const score = tokens.reduce((sum, token) => {
                const exact = token === 'c++' || token === 'c#' || token === '.net' ? text.includes(token) : new RegExp(`(^|[^a-z0-9])${token}([^a-z0-9]|$)`).test(text);
                if (exact) return sum + 2;
                const group = groups.find(g => g.includes(token));
                return sum + (group?.some(word => new RegExp(`(^|[^a-z0-9])${word}([^a-z0-9]|$)`).test(text)) ? .7 : 0);
            },0);
            return { id:p.id, score };
        }).filter(p => p.score > 0).sort((a,b) => b.score-a.score).slice(0,4);
    }
    globalThis.PortfolioSearch = { search, normalize };
})();
