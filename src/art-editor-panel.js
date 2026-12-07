// Shared control layout: fixed labels on the left, numeric inputs on the
// right at all screen widths. All fields remain keyboard and touch accessible.
import {ARTWORK_MAX_SCALE} from './shared/artwork-library.js';
const axisLabels={position:'Position',rotation:'Rotation (deg)',scale:'Scale'};
export const appearanceRows=[
 ['depth','Depth',0,2],['brightness','Brightness',0,3],
 ['contrast','Contrast',0,3],['saturation','Saturation',0,3],
 ['blackPoint','Black Point',0,.95]
];
export function editorPanelMarkup(appearance,platformRadius,originalArtwork,title='',author='',playerMode=false,scaleMin=.05){
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const axes=['position','rotation','scale'].map(prop=>
  `<label class="art-editor-field"><span class="art-field-name">${axisLabels[prop]} XYZ</span><span class="art-editor-values art-xyz">
   ${[0,1,2].map(i=>`<input type="number" step="${prop==='rotation'?'1':'.05'}" ${prop==='scale'?`min="${scaleMin}" max="${ARTWORK_MAX_SCALE}"`: ''} data-axis="${prop}-${i}" aria-label="${axisLabels[prop]} ${'XYZ'[i]}">`).join('')}
  </span></label>`
 ).join('');
 const numbers=appearanceRows.map(([key,label,min,max])=>
  `<label class="art-editor-field"><span class="art-field-name">${label}</span>
    <span class="art-editor-values"><input data-appearance="${key}" type="number" min="${min}" max="${max}" step=".01" value="${appearance[key]}"></span>
   </label>`).join('');
 const radius=originalArtwork?`<label class="art-editor-field"><span class="art-field-name">Disc Radius</span>
   <span class="art-editor-values"><input data-platform-radius type="number" min="1.5" max="14" step=".1" value="${Number(platformRadius||3).toFixed(2)}"></span></label>`:'';
 return `<header class="gm-floating-head">
   <span class="gm-floating-grab" data-gm-panel-drag role="button" tabindex="-1" aria-label="Drag to move artwork editor">${playerMode?'MY ARTWORK':'GM · Layout'}</span>
   <button type="button" data-gm-panel-toggle aria-expanded="true" aria-label="Expand or collapse editor">Hide</button>
   <button type="button" data-action="save" class="gm-floating-quick-save" aria-label="Save artwork layout">Save</button>
   <button type="button" data-action="cancel" class="gm-floating-close" aria-label="Cancel and close artwork editor">×</button>
  </header>
  <div class="gm-floating-body">
  <p data-art-name></p>
  <p class="art-editor-help">Shift+T Scale / Shift+R Rotate / Shift+G Move; Esc Cancel</p>
  <div class="art-editor-toolbar"><button data-action="scale">Scale</button><button data-action="rotate">Rotate</button><button data-action="translate">Position</button><button data-action="move">Hold to Move</button><button data-action="label-resize">Resize Label</button><button data-action="label-center">Center Label</button></div>
  <p class="art-editor-help">Select Resize Label to use eight handles. On mobile, hold the label for 0.6 s, then drag to reposition it. Moving the label does not move the artwork.</p>
  <div class="art-editor-fields">${`<label class="art-editor-field"><span class="art-field-name">Artwork Title</span><span class="art-editor-values"><input type="text" data-art-title maxlength="120" value="${String(title).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}" aria-label="Artwork Title"></span></label>`}<label class="art-editor-field"><span class="art-field-name">Artist Name</span><span class="art-editor-values"><input type="text" data-art-author maxlength="100" value="${esc(author)}" aria-label="Artist Name"></span></label>${playerMode?'':axes+radius}
   <h4>Surface Properties</h4>${numbers}
   <label class="art-editor-field"><span class="art-field-name">Tint</span><span class="art-editor-values"><input data-appearance="tint" type="color" value="${appearance.tint}"></span></label>
   ${`<label class="art-editor-field"><span class="art-field-name">Label Background</span><span class="art-editor-values"><input type="color" data-appearance="labelBackground" value="${appearance.labelBackground||'#000000'}" aria-label="Label Background"></span></label>`}
   <label class="art-editor-field"><span class="art-field-name">Label Text Color</span><span class="art-editor-values"><input type="color" data-appearance="labelColor" value="${appearance.labelColor||'#ffffff'}" aria-label="Label Text Color"></span></label>
   <label class="art-editor-field"><span class="art-field-name">Font Size (px)</span><span class="art-editor-values"><input type="range" min="18" max="120" step="1" data-appearance="labelFontSize" value="${appearance.labelFontSize||44}" aria-label="Label font size"><output data-label-font-output>${appearance.labelFontSize||44}px</output></span></label>
   <label class="art-editor-field"><span class="art-field-name">Label Width</span><span class="art-editor-values"><input type="number" min=".5" max="12" step=".05" data-appearance="labelWidth" value="${appearance.labelWidth||3.5}"></span></label>
   <label class="art-editor-field"><span class="art-field-name">Label Height</span><span class="art-editor-values"><input type="number" min=".18" max="4" step=".02" data-appearance="labelHeight" value="${appearance.labelHeight||.492}"></span></label>
   <label class="art-editor-field"><span class="art-field-name">Reveal Distance (m)</span>
    <span class="art-editor-values"><input type="range" min="3" max="80" step="1" data-appearance="labelRevealDistance" value="${appearance.labelRevealDistance??12}" aria-label="Label fade-in distance in metres"><output data-label-distance-output>${appearance.labelRevealDistance??12} m</output></span></label>
   <label class="art-editor-field"><span class="art-field-name">Near Fade (m)</span>
    <span class="art-editor-values"><input type="range" min="0" max="20" step=".25" data-appearance="labelNearFadeDistance" value="${appearance.labelNearFadeDistance??3}" aria-label="Label near fade-out distance in metres"><output data-label-near-output>${appearance.labelNearFadeDistance??3} m</output></span></label>
   <label class="art-editor-field"><span class="art-field-name">Min. Opacity</span>
    <span class="art-editor-values"><input type="range" min="0" max="1" step=".05" data-appearance="labelNearMinOpacity" value="${appearance.labelNearMinOpacity??0}" aria-label="Minimum label opacity up close"><output data-label-opacity-output>${Math.round((appearance.labelNearMinOpacity??0)*100)}%</output></span></label>
   <p class="art-editor-help">The label fades in at a distance and fades out up close. Set near fade to 0 m to disable it; 0% minimum opacity is fully transparent. Labels remain visible during GM editing.</p>
  </div>
  <p data-status>Selected · No changes</p>
  <div class="art-editor-actions"><button data-action="follow">Follow GM</button>
   <button data-action="save">Save Layout</button><button data-action="apply-own-labels">Apply label style to all my artworks</button><button data-action="cancel">Cancel / Close</button>
   <button data-action="export">Export Layout</button><button data-gm-panel-reset type="button">Reset Window</button></div>
  </div><button type="button" class="gm-floating-resize" data-gm-panel-resize aria-label="Drag to resize editor">↘</button>`;
}

export function playerArtworkAppearanceMarkup(record,layout,escape){
 const appearance={depth:0,brightness:1,contrast:1,saturation:1,blackPoint:0,tint:'#ffffff',labelBackground:'#000000',...layout?.appearance};
 const fields=appearanceRows.map(([key,label,min,max])=>
  `<label class="art-editor-field"><span class="art-field-name">${label}</span>
   <span class="art-editor-values"><input type="number" name="${key}" min="${min}" max="${max}" step=".01" value="${appearance[key]}" required></span>
  </label>`).join('');
 return `<form class="item art-bomb-appearance" data-form="art-bomb-appearance">
   <h3>${escape(record.title)} · Appearance</h3>
   <input type="hidden" name="id" value="${escape(record.id)}">
   <input type="hidden" name="revision" value="${layout?.revision||1}">
   <div class="art-editor-fields">${fields}
    <label class="art-editor-field"><span class="art-field-name">Tint</span><span class="art-editor-values"><input type="color" name="tint" value="${appearance.tint}"></span></label>
    <label class="art-editor-field"><span class="art-field-name">Label Background</span><span class="art-editor-values"><input type="color" name="labelBackground" value="${appearance.labelBackground}" aria-label="Label Background"></span></label>
    <label class="art-editor-field"><span class="art-field-name">Text Color</span><span class="art-editor-values"><input type="color" name="labelColor" value="${appearance.labelColor||'#ffffff'}"></span></label>
    <label class="art-editor-field"><span class="art-field-name">Font Size</span><span class="art-editor-values"><input type="range" name="labelFontSize" min="18" max="120" step="1" value="${appearance.labelFontSize||44}"></span></label>
    <label class="art-editor-field"><span class="art-field-name">Label Width</span><span class="art-editor-values"><input type="number" name="labelWidth" min=".5" max="12" step=".05" value="${appearance.labelWidth||3.5}"></span></label>
    <label class="art-editor-field"><span class="art-field-name">Label Height</span><span class="art-editor-values"><input type="number" name="labelHeight" min=".18" max="4" step=".02" value="${appearance.labelHeight||.492}"></span></label>
   </div>
   <button class="panel-button" type="submit">Save Appearance</button><button class="panel-button" type="button" data-apply-my-label-style>Apply label style to all my artworks</button><p class="art-editor-help">Preview colours live in 3D. Unsaved changes are reverted when you close the panel.</p>
  </form>`;
}
