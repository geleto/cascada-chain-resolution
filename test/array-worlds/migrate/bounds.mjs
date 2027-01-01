// Frozen source line numbers. These are instructions for the original
// examples, in addition to the generic split by the type of the receiver.
// The same program may need a setup port AND its original negative call.
export const bounds = {
    setup: 'Establish the needed extent with growTo! or an exact resize! on a shorter input. Repeat the old address without growth and check the rejection.',
    extent: 'Use an independently variable producer for width. Re-run a bare entry with a known extent, a real hole and an out-of-range reference.',
    choice: 'Keep the address and all original width choices. Decide separately in each world. No setup growth on this path.',
    computed: 'Repeat a computed name through literal spellings with the same prefix and value. Pair rejected length assignments with resize! for the intended change.',
    negative: 'Keep the failing or absent address. Check the first reached failure, applicable scope, receipt, unchanged length and repair.',
    generated: 'Decide from the issued program. Keep the unextended case. Split setup before generation only if the intended consumer needs the new cell.',
    existing: 'Preserve the pre-existing position, native bound or non-Array. No extra resize.',
    receiver: 'Apply the receiver rule to each instantiation. A native external Array, record or private construction has no D30 check.'
}
// Each anchor is line@offset in the named frozen file. Acorn counts UTF-16
// code units in the LF-joined source, including text on previous lines.
const byFile = {
    setup: {
        'test/array-iteration.test.js':'615@35347 623@35710',
        'test/array-length.test.js':'414@25634 479@29082 519@31455 600@36192 717@42401',
        'test/array-native-equivalence.test.js':'349@11410 375@13258 376@13358',
        'test/array-open-append.test.js':'18@1037 311@17389',
        'test/array-search.test.js':'194@11841 325@18831 344@19725',
        'test/array-splice-reference.test.js':'106@4901 390@21877 442@25309 465@26601',
        'test/array-structural-work.test.js':'270@15319 795@46398',
        'test/array-transition-capture.test.js':'154@9613',
        'test/array-view.test.js':'130@6322 256@12055 608@28736 634@29882 648@30607 663@31384',
        'test/experiments/array-held-points.mjs':'43@2180',
        'docs/phase5-probes/work-histories.mjs':'91@5407',
        'docs/phase5-probes/work-release.mjs':'46@2898',
        'test/captured-shape.test.js':'136@7522',
        'test/entry-storage.test.js':'127@8473',
        'test/fixtures/entry-history-work.js':'35@1471',
        'test/external-context.test.js':'363@14991',
        'test/external-paths.test.js':'179@10588',
        'test/fixtures/array-excluded-point.mjs':'81@5089',
        'test/fixtures/pending-push-work.js':'116@7419',
        'test/imported-storage.test.js':'83@4324',
        'test/input-preparations.test.js':'449@24664',
        'test/operation-sequences.test.js':'661@40628',
        'test/ownership-isolation.test.js':'170@9732',
        'test/ownership.test.js':'63@3559 501@29895 502@30003 717@42478',
        'test/path-operations.test.js':'998@42794 1013@43372 1014@43491 1020@43817 1061@45794',
        'test/placement-version-boundaries.test.js':'400@22699 420@23787',
        'test/scope-recovery.test.js':'726@40572 731@40851 839@46850 856@47576'
    },
    extent: {
        'test/array-length.test.js':'213@13087 362@22157 404@24791 405@24901 435@26615 470@28541 502@30389 517@31308 521@31597 539@32551 570@34448 585@35323 633@38143 654@39350 669@40126 689@41094 730@43142 1124@64767',
        'test/array-partial-captures.test.js':'257@14493 258@14597 296@16597 297@16700 394@22333 395@22462 420@23780 421@23838',
        'test/array-preparation.test.js':'144@7767',
        'test/array-range-preparation.test.js':'523@33123',
        'test/array-search.test.js':'292@17104 317@18353 318@18471 341@19551 359@20392 380@21406 397@22167 426@23477 497@27059 519@28307',
        'test/array-structural-work.test.js':'36@1872',
        'test/array-transition-capture.test.js':'80@4507',
        'test/captured-shape.test.js':'31@1623 46@2514 77@4287 123@6846 157@8530 171@9375',
        'test/entry-structure.test.js':'24@1315 95@4840 113@5832 132@6910 202@10560 220@11549 241@12772 292@15446 309@16457 332@17597 355@18550 357@18687 359@18843 394@20796 417@21943 440@23275 538@28961 605@32469 643@34235 663@35325 699@37037 720@38120 746@39539 768@40906 785@41754 813@43352 926@49559 1099@60428',
        'test/external-paths.test.js':'1405@78832',
        'test/fixtures/array-excluded-point.mjs':'79@4909 80@5033',
        'test/fixtures/array-history-depth.mjs':'366@19573',
        'test/fixtures/array-pending-history.mjs':'138@8793 367@20479',
        'test/fixtures/length-fork-work.js':'30@1595 38@2052 61@3217',
        'test/input-preparations.test.js':'444@24351',
        'test/managed-capture.test.js':'218@13535',
        'test/operation-sequences.test.js':'464@27829 597@36422 665@40915 783@48863 807@50061 832@51232 854@52548',
        'test/ownership-isolation.test.js':'162@9159 189@11024'
    },
    choice: {
        'test/array-length.test.js':'41@1992',
        'test/array-open-append.test.js':'272@15145 326@18325',
        'test/array-partial-splice.test.js':'687@42014',
        'test/array-review-regressions.test.js':'44@2343',
        'test/array-splice-reference.test.js':'547@31325 548@31377',
        'test/array-structural-work.test.js':'427@24860 455@26702',
        'test/fixtures/array-cursor-release.mjs':'101@4954 103@5058',
        'test/fixtures/array-pending-history.mjs':'509@27589 895@45913',
        'test/fixtures/array-sequence-lifetimes.mjs':'655@36224',
        'test/path-operations.test.js':'618@26917',
        'test/entry-structure.test.js':'133@6973 136@7231 396@20923 696@36854 700@37130 726@38500 927@49648',
        'test/snapshot-failure-boundaries.test.js':'59@3818'
    },
    computed: {
        'test/array-length.test.js':'280@17228',
        'test/array-native-equivalence.test.js':'13@878 14@938'
    },
    negative: {
        'test/array-capacity-layout.test.js':'292@17649 889@53921',
        'test/scope-recovery.test.js':'712@39901 746@41659 823@45951',
        'test/operation-sequences.test.js':'154@9446 666@41019',
        'test/path-operations.test.js':'1033@44312'
    },
    existing: {
        'test/array-capacity-layout.test.js':'791@47608 803@48435 818@49362 831@50129',
        'test/array-error-handoff.test.js':'229@14773',
        'test/fixtures/array-review-work.mjs':'222@13313 233@13940 252@15071',
        'test/fixtures/array-region-memory.mjs':'321@15825',
        'test/array-native-equivalence.test.js':'647@24638',
        'test/array-shared-diagnostics.test.js':'394@23810',
        'test/ownership.test.js':'727@43013',
        'test/fixtures/pending-push-work.js':'156@9588 186@11001 187@11047'
    },
    generated: {
        'test/array-native-equivalence.test.js':'417@15624'
    }
}
const selected = new Map()
for (const [decision,files] of Object.entries(byFile)) {
    for (const [file,anchors] of Object.entries(files)) {
        for (const anchor of anchors.split(' ')) {
            const id = file + ':' + anchor
            if (selected.has(id)) throw Error(id)
            selected.set(id,decision)
        }
    }
}
const relevant = site => ['index','expression','length'].includes(site.category)
export function addresses(sites) {
    const found = new Set(), rows = []
    for (const site of sites) {
        const {file,line,offset,category,kind} = site
        if (!relevant(site) || !['assignPath','poisonPath','enter'].includes(kind)) continue
        const id = file + ':' + line + '@' + offset
        if (selected.has(id)) found.add(id)
        const decision = selected.get(id) ?? (category === 'length' ? 'computed' :
            /sequences|conflict-matrix|differential|publication|generated/.test(file) ? 'generated' : 'receiver')
        rows.push({...site,decision})
    }
    for (const id of selected.keys()) if (!found.has(id)) throw Error('Missing address ' + id)
    return rows
}

// A deletion never needs setup growth. Decide the concrete receiver and
// the resolved name when porting each candidate at cutover.
export const deletionRules = {
    length: 'Deleting Array length records PropertyValidation under every spelling. Check whole Error queries, continued access and ordinary record deletion.',
    prefix: 'Select the intermediate child before deletion. A missing child can fail even when final deletion would be a no-op.',
    index: 'Keep both an existing placement and a final miss. Check holes, flags, acknowledgement and unchanged length.',
    expression: 'Resolve the helper, receiver, prefix, key and spelling. Deleting an Array method or length records one non-blocking rejection. Keep external deletion separate.'
}
export const deletions = sites => sites.filter(s => s.kind==='deletePath' && relevant(s))
    .map(s => ({...s,decision:s.indexedPrefix ? 'prefix' : s.category}))
