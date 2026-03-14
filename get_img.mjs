fetch('https://www.bancolombia.com/educacion-financiera')
    .then(res => res.text())
    .then(html => {
        const matches1 = html.match(/src=["'](.*?(?:png|jpg|jpeg|webp))["']/ig);
        const matches2 = html.match(/background-image:\s*url\(['"]?(.*?(?:png|jpg|jpeg|webp))['"]?\)/ig);
        
        const allMatches = [...(matches1 || []), ...(matches2 || [])];
        const extracted = allMatches.map(m => {
            const clean = m.replace(/src=["']/i, '').replace(/background-image:\s*url\(['"]?/i, '').replace(/["'].*$/, '').replace(/\).*$/, '');
            return clean.startsWith('/') ? 'https://www.bancolombia.com' + clean : clean;
        });
        
        const unique = Array.from(new Set(extracted)).filter(x => x.includes('educacion') || x.includes('finanzas') || !x.includes('logo'));
        console.log("Found images:", unique.slice(0, 10));
    })
    .catch(console.error);
