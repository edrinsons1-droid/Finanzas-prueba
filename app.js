document.addEventListener('DOMContentLoaded', async () => {
    // 1. Validar Usuario y cargar datos
    if(!APP_STATE.userId && !window.location.href.includes('index.html') && !window.location.href.includes('login.html')) {
        return; // Redirected by supabase.js
    }

    if(APP_STATE.userId && document.getElementById('user-display')) {
        document.getElementById('user-display').textContent = APP_STATE.userName || 'Usuario';
        await reloadData();
        setupNavigation();
        setupFormListeners();
    }
    
    // 2. Setup menu/logout
    document.getElementById('btn-logout')?.addEventListener('click', () => {
        localStorage.removeItem('finance_user_id');
        localStorage.removeItem('finance_user_name');
        window.location.href = 'index.html';
    });
    
    // 3. Setup Dark Mode
    const themeToggle = document.getElementById('theme-toggle');
    if (themeToggle) {
        if (localStorage.getItem('finance_theme') === 'dark') {
            document.body.classList.add('dark-theme');
            themeToggle.textContent = '☀️ Modo Claro';
            updateChartTheme(true);
        }
        themeToggle.addEventListener('click', () => {
            document.body.classList.toggle('dark-theme');
            const isDark = document.body.classList.contains('dark-theme');
            localStorage.setItem('finance_theme', isDark ? 'dark' : 'light');
            themeToggle.textContent = isDark ? '☀️ Modo Claro' : '🌙 Modo Oscuro';
            updateChartTheme(isDark);
        });
    }
});

async function reloadData() {
    await loadUserData(); // from supabase.js
    renderDashboard();
    renderTransactions();
    renderGoals();
}

function setupNavigation() {
    const links = document.querySelectorAll('.sidebar-menu a');
    const sections = document.querySelectorAll('.content-section');

    links.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            links.forEach(l => l.classList.remove('active'));
            link.classList.add('active');

            sections.forEach(s => s.style.display = 'none');
            const target = document.getElementById(link.dataset.section);
            if(target) target.style.display = 'block';

            // Resizing charts if entering dashboard
            if(link.dataset.section === 'sec-dashboard') {
                setTimeout(renderCharts, 100);
            }
        });
    });
}

function setupFormListeners() {
    // FORM: TRANSACCION
    const formTrx = document.getElementById('form-trx');
    const cancelTrx = document.getElementById('btn-cancel-trx');
    
    cancelTrx?.addEventListener('click', () => {
        formTrx.reset();
        document.getElementById('trx-id').value = '';
        cancelTrx.style.display = 'none';
        document.getElementById('btn-save-trx').textContent = "Guardar Transacción";
    });

    formTrx?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('btn-save-trx');
        btn.disabled = true;

        const trxData = {
            user_id: APP_STATE.userId,
            tipo: document.getElementById('trx-tipo').value,
            nombre: document.getElementById('trx-nombre').value,
            categoria: document.getElementById('trx-categoria').value,
            monto: parseFloat(document.getElementById('trx-monto').value),
            fecha: document.getElementById('trx-fecha').value,
            descripcion: document.getElementById('trx-desc').value
        };

        const idEdit = document.getElementById('trx-id').value;
        if(idEdit) {
            // Edit
            await supabaseClient.from('transactions').update(trxData).eq('id', idEdit);
        } else {
            // New
            await supabaseClient.from('transactions').insert([trxData]);
        }
        
        formTrx.reset();
        cancelTrx.style.display = 'none';
        btn.textContent = "Guardar Transacción";
        btn.disabled = false;
        await reloadData();
    });

    // FORM: META
    const formMeta = document.getElementById('form-meta');
    formMeta?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = {
            user_id: APP_STATE.userId,
            nombre_meta: document.getElementById('meta-nombre').value,
            monto_objetivo: parseFloat(document.getElementById('meta-objetivo').value),
            monto_actual: parseFloat(document.getElementById('meta-actual').value) || 0,
            fecha_limite: document.getElementById('meta-fecha').value || null
        };

        await supabaseClient.from('goals').insert([data]);
        formMeta.reset();
        await reloadData();
    });

    // Filtros de tabla
    document.getElementById('filter-date')?.addEventListener('change', renderTransactions);
    document.getElementById('filter-text')?.addEventListener('input', renderTransactions);

    // Export CSV
    const btnExportCSV = document.getElementById('btn-export-csv');
    if(btnExportCSV) {
        btnExportCSV.addEventListener('click', () => {
             exportTransactionsToCSV();
        });
    }

    // Borrar todo
    const btnDeleteAll = document.getElementById('btn-delete-all');
    if(btnDeleteAll) {
        btnDeleteAll.addEventListener('click', () => {
             window.deleteAllTrx();
        });
    }
}

function renderDashboard() {
    const trxs = APP_STATE.transactions;
    let totalIngresos = 0;
    let totalGastos = 0;

    trxs.forEach(t => {
        const v = parseFloat(t.monto);
        if(t.tipo === 'ingreso') totalIngresos += v;
        else totalGastos += v;
    });

    document.getElementById('kpi-balance').textContent = fmtMoney(totalIngresos - totalGastos);
    document.getElementById('kpi-ingresos').textContent = fmtMoney(totalIngresos);
    document.getElementById('kpi-gastos').textContent = fmtMoney(totalGastos);

    const ut = trxs[0];
    document.getElementById('kpi-ultimo').textContent = ut ? `${ut.nombre} (${fmtMoney(ut.monto)})` : 'Ninguno';

    renderBudgetWidget(trxs);
    generateSmartAnalysis(trxs);
    renderCharts();
}

function renderBudgetWidget(trxs) {
    if(!APP_STATE.userId) return;
    const limitInfo = localStorage.getItem(`finance_budget_${APP_STATE.userId}`);
    const budgetLimit = limitInfo ? parseFloat(limitInfo) : 0;
    
    // Gastos del mes actual
    const mesActual = new Date().toISOString().substring(0,7);
    const gastosMes = trxs.filter(t => t.tipo === 'gasto' && t.fecha.startsWith(mesActual));
    const totalGastado = gastosMes.reduce((acc, t) => acc + parseFloat(t.monto), 0);

    const spentEl = document.getElementById('budget-spent');
    const limitEl = document.getElementById('budget-limit');
    const barEl = document.getElementById('budget-bar');
    const statusEl = document.getElementById('budget-status');

    if(!spentEl) return;

    spentEl.textContent = fmtMoney(totalGastado);
    limitEl.textContent = budgetLimit > 0 ? fmtMoney(budgetLimit) : 'No definido';

    if (budgetLimit > 0) {
        let pct = (totalGastado / budgetLimit) * 100;
        if (pct > 100) pct = 100;
        
        barEl.style.width = `${pct}%`;
        
        if (pct < 75) {
            barEl.style.backgroundColor = 'var(--success-color)';
            statusEl.innerHTML = `Tienes un buen margen este mes.`;
        } else if (pct < 95) {
            barEl.style.backgroundColor = 'var(--warning-color)';
            statusEl.innerHTML = `<span class="text-warning">Precaución:</span> Estás cerca de tu límite mensual.`;
        } else {
            barEl.style.backgroundColor = 'var(--danger-color)';
            statusEl.innerHTML = `<span class="text-danger">Aviso:</span> Has excedido o estás a punto de exceder tu límite.`;
        }
    } else {
        barEl.style.width = '0%';
        barEl.style.backgroundColor = 'var(--border-color)';
        statusEl.innerHTML = `Configura un límite para llevar mejor control de tus gastos.`;
    }

    const btnEdit = document.getElementById('btn-edit-budget');
    // Ensure we don't attach multiple listeners using a simple clone-replace pattern or an onclick
    if(btnEdit) {
        btnEdit.onclick = () => {
            const currentStr = budgetLimit > 0 ? budgetLimit : '';
            const val = prompt("Ingresa tu nuevo límite de presupuesto mensual:", currentStr);
            if (val !== null) {
                const num = parseFloat(val);
                if (!isNaN(num) && num >= 0) {
                    localStorage.setItem(`finance_budget_${APP_STATE.userId}`, num);
                    renderDashboard();
                } else if (val.trim() === '') {
                    localStorage.removeItem(`finance_budget_${APP_STATE.userId}`);
                    renderDashboard();
                } else {
                    alert("Cantidad inválida.");
                }
            }
        };
    }
}

function generateSmartAnalysis(trxs) {
    const list = document.getElementById('analysis-list');
    list.innerHTML = '';
    const dateQuery = new Date().toISOString().substring(0,7); // yyyy-mm

    // Filtrar mes actual
    const mesActual = trxs.filter(t => t.fecha.startsWith(dateQuery));
    const gastosMesActual = mesActual.filter(t => t.tipo === 'gasto');
    
    if(trxs.length === 0) {
        list.innerHTML = '<li>Ingresa tus primeros movimientos para comenzar el análisis.</li>';
        return;
    }

    // 1. Categoría mayor gasto
    const catMap = {};
    gastosMesActual.forEach(g => { catMap[g.categoria] = (catMap[g.categoria] || 0) + parseFloat(g.monto); });
    const topCat = Object.entries(catMap).sort((a,b)=>b[1]-a[1])[0];
    
    if(topCat) {
        list.insertAdjacentHTML('beforeend', `<li>Estás gastando la mayor parte en <strong>${topCat[0]}</strong> (${fmtMoney(topCat[1])} este mes).</li>`);
    } else {
        list.insertAdjacentHTML('beforeend', `<li>No hay grandes consumos registrados este mes todavía.</li>`);
    }

    // 2. Ahorro
    const ingrTot = mesActual.filter(t=>t.tipo==='ingreso').reduce((ac,t)=>ac+parseFloat(t.monto), 0);
    const gastTot = gastosMesActual.reduce((ac,t)=>ac+parseFloat(t.monto), 0);
    
    if(gastTot > ingrTot && ingrTot > 0) {
        list.insertAdjacentHTML('beforeend', `<li><span class="text-danger">Aviso:</span> Tus gastos están superando a tus ingresos de este mes.</li>`);
    } else if(ingrTot > 0) {
        const ahorroVar = ((ingrTot - gastTot) / ingrTot) * 100;
        if(ahorroVar >= 20) {
            list.insertAdjacentHTML('beforeend', `<li><span class="text-success">¡Excelente!</span> Tienes buen margen de ganancia este mes (${ahorroVar.toFixed(1)}%).</li>`);
        } else {
            list.insertAdjacentHTML('beforeend', `<li>Podrías ahorrar más identificando gastos hormiga en ${topCat ? topCat[0] : 'tus compras'}. Tu margen actual es de solo ${ahorroVar.toFixed(1)}%.</li>`);
        }
    }
}

function renderTransactions() {
    const tbody = document.getElementById('table-trx');
    if(!tbody) return;

    const filterDate = document.getElementById('filter-date').value;
    const filterText = document.getElementById('filter-text').value.toLowerCase();

    let data = APP_STATE.transactions;

    if(filterDate) data = data.filter(t => t.fecha === filterDate);
    if(filterText) {
        data = data.filter(t => t.nombre.toLowerCase().includes(filterText) || t.categoria.toLowerCase().includes(filterText));
    }

    tbody.innerHTML = '';
    if(data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No hay transacciones guardadas.</td></tr>';
        return;
    }

    data.forEach(t => {
        const isGasto = t.tipo === 'gasto';
        const cssClass = isGasto ? 'text-danger' : 'text-success';
        
        tbody.insertAdjacentHTML('beforeend', `
            <tr>
                <td>${t.fecha}</td>
                <td class="${cssClass}" style="text-transform:capitalize;">${t.tipo}</td>
                <td>${t.nombre}</td>
                <td>${t.categoria}</td>
                <td style="font-weight:600;">${isGasto ? '-' : '+'}${fmtMoney(t.monto)}</td>
                <td>
                    <button class="btn-secondary" onclick="editTrx('${t.id}')">Editar</button>
                    <button class="btn-primary" style="background:var(--danger-color)" onclick="deleteTrx('${t.id}')">X</button>
                </td>
            </tr>
        `);
    });
}

function exportTransactionsToCSV() {
    let data = APP_STATE.transactions;
    const filterDate = document.getElementById('filter-date')?.value;
    const filterText = document.getElementById('filter-text')?.value.toLowerCase();

    if(filterDate) data = data.filter(t => t.fecha === filterDate);
    if(filterText) {
        data = data.filter(t => t.nombre.toLowerCase().includes(filterText) || t.categoria.toLowerCase().includes(filterText));
    }

    if(data.length === 0) {
        alert("No hay transacciones para exportar.");
        return;
    }

    const headers = ['Fecha', 'Tipo', 'Concepto', 'Categoría', 'Monto', 'Descripción'];
    const csvRows = [];
    csvRows.push(headers.join(','));

    data.forEach(t => {
        const row = [
            t.fecha,
            t.tipo,
            `"${t.nombre.replace(/"/g, '""')}"`,
            `"${t.categoria.replace(/"/g, '""')}"`,
            t.monto,
            `"${(t.descripcion || '').replace(/"/g, '""')}"`
        ];
        csvRows.push(row.join(','));
    });

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `transacciones_${new Date().toISOString().substring(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

window.editTrx = (id) => {
    const t = APP_STATE.transactions.find(x => x.id === id);
    if(!t) return;
    document.getElementById('trx-id').value = t.id;
    document.getElementById('trx-tipo').value = t.tipo;
    document.getElementById('trx-nombre').value = t.nombre;
    document.getElementById('trx-categoria').value = t.categoria;
    document.getElementById('trx-monto').value = t.monto;
    document.getElementById('trx-fecha').value = t.fecha;
    document.getElementById('trx-desc').value = t.descripcion || '';
    
    document.getElementById('btn-save-trx').textContent = "Actualizar Transacción";
    document.getElementById('btn-cancel-trx').style.display = 'inline-block';
};

window.deleteTrx = async (id) => {
    if(!confirm("¿Deseas eliminar esta transacción?")) return;
    await supabaseClient.from('transactions').delete().eq('id', id);
    await reloadData();
};

window.deleteAllTrx = async () => {
    if(!APP_STATE.userId) return;
    if(!confirm("⚠️ ¿Estás COMPLETAMENTE SEGURO de querer borrar TODOS tus ingresos y gastos? Esta acción no se puede deshacer.")) return;
    
    // Delete all transactions where user_id matches the current user
    await supabaseClient.from('transactions').delete().eq('user_id', APP_STATE.userId);
    await reloadData();
};

window.deleteGoal = async (id) => {
    if(!confirm("¿Eliminar meta?")) return;
    await supabaseClient.from('goals').delete().eq('id', id);
    await reloadData();
};

function renderGoals() {
    const goalsC = document.getElementById('goals-container');
    if(!goalsC) return;

    goalsC.innerHTML = '';
    if(APP_STATE.goals.length === 0) {
        goalsC.innerHTML = '<p style="grid-column: 1/-1; color: var(--text-muted);">No has establecido ninguna meta.</p>';
        return;
    }

    APP_STATE.goals.forEach(g => {
        const obj = parseFloat(g.monto_objetivo);
        const curr = parseFloat(g.monto_actual);
        const pct = Math.min(100, Math.max(0, (curr / obj) * 100)); // Clamp 0-100
        const restante = Math.max(0, obj - curr);

        const fechaSrt = g.fecha_limite ? `<p style="font-size: 0.8rem; margin-top: 0.5rem; color:var(--text-muted)">📅 Fecha límite: ${g.fecha_limite}</p>` : '';

        goalsC.insertAdjacentHTML('beforeend', `
            <div class="goal-card">
                <h3 style="margin-bottom:0.5rem;">${g.nombre_meta}</h3>
                <div style="display:flex; justify-content:space-between; font-size: 0.85rem;">
                    <span>Ahorrado: <strong>${fmtMoney(curr)}</strong></span>
                    <span>Meta: <strong>${fmtMoney(obj)}</strong></span>
                </div>
                <div class="progress-bar-bg">
                    <div class="progress-bar-fill" style="width: ${pct}%"></div>
                </div>
                <p style="font-size:0.85rem; color:var(--text-muted)">
                    Progreso: <strong>${pct.toFixed(1)}%</strong>
                    ${restante > 0 ? `<br>Faltan: ${fmtMoney(restante)}` : '<br><span class="text-success">¡Meta Completada!</span>'}
                </p>
                ${fechaSrt}
                <div class="goal-actions">
                    <button class="btn-secondary" onclick="deleteGoal('${g.id}')">Eliminar Meta</button>
                    <!-- In a real app we would have 'add funds' button logic here -->
                </div>
            </div>
        `);
    });
}
