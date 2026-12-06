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
    function classifier() {
        let weights = [0, 0, 0], epochs = 0;
        const predict = (x, y) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, weights[0] * x + weights[1] * y + weights[2]))));
        return {
            predict,
            train(points, count = 40) {
                if (!points.length) return;
                for (let i = 0; i < count; i++) {
                    const gradient = [0, 0, 0];
                    for (const point of points) {
                        const error = predict(point.x, point.y) - point.label;
                        gradient[0] += error * point.x;
                        gradient[1] += error * point.y;
                        gradient[2] += error;
                    }
                    weights = weights.map((value, index) => value - .9 * gradient[index] / points.length);
                    epochs++;
                }
            },
            accuracy(points) {
                return points.length ? points.filter(point => Number(predict(point.x, point.y) >= .5) === point.label).length / points.length : null;
            },
            get epochs() { return epochs; },
        };
    }
    function route(endpoint, projects) {
        if (endpoint === 'GET /health') return { code: 200, trace: [0, 1, 3], body: { status: 'ok', environment: 'local-demo' } };
        if (endpoint === 'GET /projects') return { code: 200, trace: [0, 1, 2, 3], body: { source: 'portfolio', count: projects.length, projects: projects.slice(0, 3).map(project => ({ id: project.id })) } };
        return { code: 404, trace: [0, 3], body: { error: 'Route not found', endpoint } };
    }
    function formatJSON(source) {
        try {
            const value = JSON.parse(source), formatted = JSON.stringify(value, null, 2);
            return { ok: true, formatted, bytes: new TextEncoder().encode(formatted).length,
                keys: value && typeof value === 'object' ? Object.keys(value).length : 0 };
        } catch { return { ok: false }; }
    }
    return { transform, classifier, route, formatJSON };
});
