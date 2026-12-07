/* Small real computations shared by the labs and their tests. No remote calls. */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.PortfolioPerspectiveModels = factory();
})(typeof window === 'object' ? window : this, () => {
    'use strict';
    function transform(values, operations) {
        let result = [...values];
        if (operations.filter) result = result.filter(value => value > 5);
        if (operations.map) result = result.map(value => value * 2);
        if (operations.sort) result.sort((a, b) => a - b);
        return result;
    }
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    function npc() {
        const agent = { x: 100, y: 105, health: 75, vision: 140, target: { x: 315, y: 80 } };
        const patrol = [[75, 65], [175, 65], [175, 145], [75, 145]];
        let waypoint = 0;
        const distance = () => Math.hypot(agent.target.x - agent.x, agent.target.y - agent.y);
        function decision() {
            if (agent.health < 30 && distance() < agent.vision * 1.5) return 'retreat';
            return distance() <= agent.vision ? 'chase' : 'patrol';
        }
        return {
            agent, distance, decision,
            target(x, y) { agent.target.x = clamp(x, 12, 388); agent.target.y = clamp(y, 12, 178); },
            step(delta) {
                const state = decision(), dt = clamp(delta, 0, .1);
                let dx, dy, speed = 65;
                if (state === 'retreat') { dx = agent.x - agent.target.x; dy = agent.y - agent.target.y; speed = 95; }
                else if (state === 'chase') { dx = agent.target.x - agent.x; dy = agent.target.y - agent.y; speed = 85; }
                else {
                    [dx, dy] = [patrol[waypoint][0] - agent.x, patrol[waypoint][1] - agent.y];
                    if (Math.hypot(dx, dy) < 5) waypoint = (waypoint + 1) % patrol.length;
                }
                const length = Math.hypot(dx, dy);
                if (length > 2) {
                    agent.x = clamp(agent.x + (dx || 0) / length * Math.min(speed * dt, length), 12, 388);
                    agent.y = clamp(agent.y + (dy || 0) / length * Math.min(speed * dt, length), 12, 178);
                } else if (state === 'retreat') agent.x = clamp(agent.x + speed * dt, 12, 388);
                return decision();
            },
        };
    }
    function route(endpoint, projects) {
        if (endpoint === 'GET /health') return { code: 200, trace: [0, 1, 3], body: { status: 'ok', environment: 'local-demo' } };
        if (endpoint === 'GET /projects') return { code: 200, trace: [0, 1, 2, 3], body: { source: 'portfolio', count: projects.length, projects: projects.slice(0, 3).map(project => ({ id: project.id })) } };
        return { code: 404, trace: [0, 3], body: { error: 'Route not found', endpoint } };
    }
    function contrast(first, second) {
        const luminance = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
            .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
            .reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
        const values = [luminance(first), luminance(second)].sort((a, b) => a - b);
        return (values[1] + .05) / (values[0] + .05);
    }
    function gitGraph() {
        const commits = [{ id: 0, parents: [], branch: 'main' }];
        const heads = { main: 0 };
        let active = 'main';
        function append(parents) {
            if (commits.length >= 12) return { ok: false, kind: 'limit' };
            const id = commits.length;
            commits.push({ id, parents, branch: active }); heads[active] = id;
            return { ok: true, kind: 'commit', command: `git commit -m "step-${id}"` };
        }
        function ancestor(base, head) {
            const queue = [head], visited = new Set();
            while (queue.length) {
                const id = queue.pop();
                if (id === base) return true;
                if (visited.has(id)) continue;
                visited.add(id); queue.push(...commits[id].parents);
            }
            return false;
        }
        return {
            state: () => ({ active, heads: { ...heads }, commits: commits.map(c => ({ ...c, parents: [...c.parents] })) }),
            commit: () => append([heads[active]]),
            branch() {
                if (heads.feature !== undefined) return { ok: false, kind: 'exists' };
                heads.feature = heads[active]; active = 'feature';
                return { ok: true, kind: 'branch', command: 'git switch -c feature' };
            },
            checkout(branch) {
                if (!Object.hasOwn(heads, branch)) return { ok: false, kind: 'missing' };
                active = branch; return { ok: true, kind: 'checkout', command: `git switch ${branch}` };
            },
            merge() {
                if (active !== 'main') return { ok: false, kind: 'need_main' };
                if (heads.feature === undefined) return { ok: false, kind: 'missing' };
                if (ancestor(heads.feature, heads.main)) return { ok: true, kind: 'same', command: 'git merge feature' };
                if (ancestor(heads.main, heads.feature)) {
                    heads.main = heads.feature; return { ok: true, kind: 'fast-forward', command: 'git merge feature --ff' };
                }
                const result = append([heads.main, heads.feature]);
                return result.ok ? { ok: true, kind: 'merge', command: 'git merge feature' } : result;
            },
        };
    }
    return { transform, npc, route, contrast, gitGraph };
});
