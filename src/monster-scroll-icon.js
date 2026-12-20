// Single source of truth for the artist-drawn red monster head.
// The bag and minimap reuse the exact linework and paint attributes.
export const monsterScrollFaceAttributes=Object.freeze({
 viewBox:'155 130 710 900',fill:'none',stroke:'#ff160b',
 'stroke-width':'21','stroke-linecap':'round','stroke-linejoin':'round'
});
export const monsterScrollFacePath='M325 445Q330 410 358 345T401 217V176L398 430Q400 435 414 435Q575 440 667 463Q695 468 697 452L750 236Q760 181 772 265Q785 360 779 486Q858 716 755 878Q677 995 517 984H441Q306 978 220 810Q163 675 272 526Q305 474 320 485M307 510L442 607M307 510L354 646Q389 681 428 580M465 527L484 581M606 533Q600 588 583 602M738 569Q677 611 617 629Q642 675 670 663L724 533M358 752Q544 772 715 752M337 713L382 854Q409 880 406 742L455 847Q477 866 471 742L518 855Q541 857 543 762L604 870Q622 875 627 741L704 856Q730 862 725 751';
const face=monsterScrollFaceAttributes;
export const guardFace=`<svg aria-label="Monster scroll" role="img" viewBox="${face.viewBox}" x="29" y="9" width="42" height="46" style="vertical-align:middle;pointer-events:none;max-width:100%;max-height:100%" fill="${face.fill}" stroke="${face.stroke}" stroke-width="${face['stroke-width']}" stroke-linecap="${face['stroke-linecap']}" stroke-linejoin="${face['stroke-linejoin']}"><path d="${monsterScrollFacePath}"/></svg>`;
