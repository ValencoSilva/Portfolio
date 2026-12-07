const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');

function harness() {
    let focused;
    const emitted = [], listeners = new Map();
    const localeContext = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(root,'assets/js/locales.js'),'utf8'),localeContext);
    function element(dataset = {}) {
        const callbacks = new Map();
        return { dataset, hidden:true, isConnected:true, attributes:{}, label:{dataset:{}},
            classList:{toggle(){}},
            querySelector(){return this.label;},
            addEventListener(type,callback){callbacks.set(type,callback);},
            fire(type,event={}){callbacks.get(type)?.(event);},
            setAttribute(name,value){this.attributes[name]=value;},
            focus(){focused=this;},
        };
    }
    const triggers=['current','snake','pong','dodge'].map(game=>element({recordsOpen:game}));
    const canvases=['snake','pong','dodge'].map(id=>Object.assign(element(),{id}));
    const close=element(), selector=Object.assign(element(),{value:'snake'});
    const dialog=Object.assign(element(),{open:false,
        showModal(){this.open=true;close.focus();},
        close(){this.open=false;this.fire('close');},
        getBoundingClientRect(){return {left:100,right:500,top:100,bottom:500};},
    });
    const document={documentElement:{lang:'en'},
        querySelector: selector=>selector==='[data-arcade]'?{querySelectorAll:()=>canvases}:close,
        querySelectorAll:()=>triggers,
        getElementById:id=>id==='arcadeRecordsDialog'?dialog:selector,
        addEventListener:(type,callback)=>listeners.set(type,callback),
        dispatchEvent:event=>{emitted.push(event);if(event.type==='portfolio:arcadeselect')selector.value=event.detail.game;},
    };
    vm.runInNewContext(fs.readFileSync(path.join(root,'assets/js/arcade.js'),'utf8'),{
        document,window:localeContext.window,
        CustomEvent:class {constructor(type,options){this.type=type;this.detail=options.detail;}},
    });
    return {triggers,canvases,dialog,selector,close,emitted,listeners,document,get focused(){return focused;}};
}

test('records open for the requested game and close restores focus to the opener',()=>{
    const h=harness();
    assert.ok(h.triggers.every(button=>!button.hidden));
    h.triggers[2].fire('click');
    assert.equal(h.dialog.open,true);
    assert.equal(h.emitted.at(-1).detail.game,'pong');
    assert.equal(h.selector.value,'pong');
    assert.equal(h.focused,h.close);
    h.close.fire('click');
    assert.equal(h.dialog.open,false);
    assert.equal(h.focused,h.triggers[2]);
    h.canvases[2].fire('focus');h.triggers[0].fire('click');
    assert.equal(h.emitted.at(-1).detail.game,'dodge','the header follows the most recently focused game');
});

test('finished rounds expose registration without automatically opening a modal',()=>{
    const h=harness();
    h.listeners.get('portfolio:gameend')({detail:{game:'snake'}});
    assert.equal(h.dialog.open,false);
    assert.equal(h.triggers[1].label.dataset.i18n,'arcade_record_ready');
    assert.equal(h.triggers[2].label.dataset.i18n,'arcade_records');
    h.document.documentElement.lang='pt-BR';h.listeners.get('portfolio:languagechange')();
    assert.equal(h.triggers[1].label.textContent,'Registrar recorde');
    assert.equal(h.triggers[1].attributes['aria-label'],'Abrir ranking de Snake');
    h.listeners.get('portfolio:scoresaved')({detail:{game:'snake'}});
    assert.equal(h.triggers[1].label.dataset.i18n,'arcade_records');
});

test('backdrop dismissal ignores clicks inside the dialog and restores focus',()=>{
    const h=harness();h.triggers[1].fire('click');
    h.dialog.fire('click',{target:h.dialog,clientX:200,clientY:200});
    assert.equal(h.dialog.open,true);
    h.dialog.fire('click',{target:{},clientX:0,clientY:0});
    assert.equal(h.dialog.open,true);
    h.dialog.fire('click',{target:h.dialog,clientX:10,clientY:200});
    assert.equal(h.dialog.open,false);assert.equal(h.focused,h.triggers[1]);
});
