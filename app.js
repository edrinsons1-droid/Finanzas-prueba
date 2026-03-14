document.addEventListener('DOMContentLoaded', async () => {
    try {
        // 1 iniciar supabase & 2 obtener usuario & 3 guardar userId
        await initUser();
        requireAuth();

        // 4. Validar Usuario y cargar datos del sistema
        if(userId && document.getElementById('user-display')) {
            document.getElementById('user-display').textContent = APP_STATE.userName || 'Usuario';
            
            // 4. Setup listeners first (safety)
            setupNavigation();
            setupFormListeners();
            
            // 5 cargar dashboard data
            await loadCategories();
            await reloadData();

            // 5 cargar DAP, 6 cargar amigos
            if (typeof loadDapProcesses === 'function') await loadDapProcesses();
            if (typeof loadFriendRequests === 'function') await loadFriendRequests();
            if (typeof loadFriends === 'function') await loadFriends();
            
            // Ocultar Loader una vez todo se ha cargado
            const loader = document.getElementById('loader');
            if(loader) loader.style.display = 'none';
        }
    } catch(err) {
        console.error("Error inicializando la app:", err);
        const loader = document.getElementById('loader');
        if(loader) loader.style.display = 'none';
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
            themeToggle.textContent = '\u2699\uFE0F Modo Claro';
            updateChartTheme(true);
        }
        themeToggle.addEventListener('click', () => {
            document.body.classList.toggle('dark-theme');
            const isDark = document.body.classList.contains('dark-theme');
            localStorage.setItem('finance_theme', isDark ? 'dark' : 'light');
            themeToggle.textContent = isDark ? '\u2600\uFE0F Modo Claro' : '\uD83C\uDF19 Modo Oscuro';
            updateChartTheme(isDark);
        });
    }
});

async function reloadData() {
    await loadUserData(); // from supabase.js
    await loadCategories(); // ensure categories are loaded/updated
    renderDashboard();
    renderTransactions();
    renderGoals();
}

// -- Category Management --
async function loadCategories() {
    const trxTipo = document.getElementById('trx-tipo');
    if (!trxTipo) return;

    // Load Default + User Specific categories from table
    const { data: catData, error } = await supabaseClient
        .from('user_categories')
        .select('*')
        .or(`user_id.eq.${APP_STATE.userId},is_default.eq.true`)
        .order('is_default', { ascending: false })
        .order('nombre', { ascending: true });

    if (error) {
        console.error("Error loading categories", error);
        return;
    }

    APP_STATE.categories = catData || [];
    renderCategoryDropdown();
}

function renderCategoryDropdown() {
    const trxTipo = document.getElementById('trx-tipo');
    const selectCat = document.getElementById('trx-categoria');
    if (!trxTipo || !selectCat) return;

    const currentType = trxTipo.value; // 'gasto' or 'ingreso'
    
    // Remember currently selected if possible
    const currentVal = selectCat.value;

    selectCat.innerHTML = '';
    
    const filteredCats = APP_STATE.categories.filter(c => c.tipo === currentType);
    
    // Group by default vs custom if desired, or just list them all.
    filteredCats.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.nombre;
        // Optionally mark custom ones
        opt.textContent = c.is_default ? c.nombre : `${c.nombre} (Personalizada)`;
        opt.dataset.id = c.id;
        opt.dataset.isDefault = c.is_default;
        selectCat.appendChild(opt);
    });

    // Try to re-select
    if (currentVal && Array.from(selectCat.options).some(o => o.value === currentVal)) {
        selectCat.value = currentVal;
    }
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
            monto: parseFloat(document.getElementById('trx-monto').value) || 0,
            fecha: document.getElementById('trx-fecha').value,
            descripcion: document.getElementById('trx-desc').value
        };

        try {
            const idEdit = document.getElementById('trx-id').value;
            let result;
            if(idEdit) {
                // Edit
                result = await supabaseClient.from('transactions').update(trxData).eq('id', idEdit);
            } else {
                // New
                result = await supabaseClient.from('transactions').insert([trxData]);
            }

            if(result && result.error) {
                throw result.error;
            }
            
            showToast(trxData.tipo === 'gasto' ? "Gasto registrado correctamente." : "Ingreso agregado exitosamente.", "success");

            formTrx.reset();
            cancelTrx.style.display = 'none';
            btn.textContent = "Guardar Transacción";
            await reloadData();
        } catch (err) {
            console.error(err);
            showToast("Error al guardar: " + (err.message || "Desconocido"), "error");
        } finally {
            btn.disabled = false;
        }
    });

    // Handle Type Change for Categories
    const trxTipo = document.getElementById('trx-tipo');
    if (trxTipo) {
        trxTipo.addEventListener('change', renderCategoryDropdown);
    }

    // Handle Adding New Category
    const btnAddCategory = document.getElementById('btn-add-category');
    if (btnAddCategory) {
        btnAddCategory.addEventListener('click', async () => {
            const currentType = document.getElementById('trx-tipo').value;
            const newCatName = prompt(`Escribe el nombre de la nueva categoría de ${currentType}:`);
            
            if (!newCatName || newCatName.trim() === '') return;
            
            // Validate existance
            if (APP_STATE.categories.some(c => c.nombre.toLowerCase() === newCatName.trim().toLowerCase() && c.tipo === currentType)) {
                showToast("Esta categoría ya existe.", "error");
                return;
            }

            try {
                const { error } = await supabaseClient.from('user_categories').insert([{
                    user_id: APP_STATE.userId,
                    nombre: newCatName.trim(),
                    tipo: currentType,
                    is_default: false
                }]);

                if (error) throw error;

                showToast(`Categoría "${newCatName}" agregada.`, "success");
                await loadCategories();
                
                // Select the newly added one
                const selectCat = document.getElementById('trx-categoria');
                if (selectCat) selectCat.value = newCatName.trim();

            } catch (err) {
                console.error(err);
                showToast("Error al crear la categoría.", "error");
            }
        });
    }

    // Handle Deleting Category
    const btnDelCategory = document.getElementById('btn-delete-category');
    if (btnDelCategory) {
        btnDelCategory.addEventListener('click', async () => {
            const selectCat = document.getElementById('trx-categoria');
            if (!selectCat || selectCat.selectedIndex === -1) return;
            
            const selectedOpt = selectCat.options[selectCat.selectedIndex];
            const isDefault = selectedOpt.dataset.isDefault === 'true';
            const catId = selectedOpt.dataset.id;
            const catName = selectedOpt.value;

            if (isDefault) {
                showToast("No puedes eliminar una categoría predeterminada del sistema.", "error");
                return;
            }

            if (!confirm(`¿Estás seguro de que deseas eliminar la categoría "${catName}"?`)) return;

            try {
                const { error } = await supabaseClient.from('user_categories').delete().eq('id', catId);
                if (error) throw error;

                showToast(`Categoría "${catName}" eliminada.`, "info");
                await loadCategories(); // refresh dropdown
                
            } catch (err) {
                console.error(err);
                showToast("Error al eliminar la categoría.", "error");
            }
        });
    }

    const formMeta = document.getElementById('form-meta');
    formMeta?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btnMeta = formMeta.querySelector('button[type="submit"]');
        if(btnMeta) btnMeta.disabled = true;

        const data = {
            user_id: APP_STATE.userId,
            nombre_meta: document.getElementById('meta-nombre').value,
            monto_objetivo: parseFloat(document.getElementById('meta-objetivo').value) || 0,
            monto_actual: parseFloat(document.getElementById('meta-actual').value) || 0,
            fecha_limite: document.getElementById('meta-fecha').value || null
        };

        try {
            const { error } = await supabaseClient.from('goals').insert([data]);
            if (error) throw error;
            
            showToast("Meta creada exitosamente.", "success");
            formMeta.reset();
            await reloadData();
        } catch(err) {
            console.error(err);
            showToast("Error al guardar: " + (err.message || "Desconocido"), "error");
        } finally {
            const btnMeta = formMeta.querySelector('button[type="submit"]');
            if(btnMeta) btnMeta.disabled = false;
        }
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
        const v = parseFloat(t.monto) || 0;
        if(t.tipo === 'ingreso') totalIngresos += v;
        else totalGastos += v;
    });

    document.getElementById('kpi-balance').textContent = fmtMoney(totalIngresos - totalGastos);
    document.getElementById('kpi-ingresos').textContent = fmtMoney(totalIngresos);
    document.getElementById('kpi-gastos').textContent = fmtMoney(totalGastos);

    const goalSum = APP_STATE.goals.reduce((acc, g) => acc + parseFloat(g.monto_actual || 0), 0);
    const ahorrosEl = document.getElementById('kpi-ahorros');
    if(ahorrosEl) ahorrosEl.textContent = fmtMoney(goalSum);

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
    const totalGastado = gastosMes.reduce((acc, t) => acc + (parseFloat(t.monto) || 0), 0);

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
                    showToast("Cantidad inválida.", "error");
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
    gastosMesActual.forEach(g => { catMap[g.categoria] = (catMap[g.categoria] || 0) + (parseFloat(g.monto) || 0); });
    const topCat = Object.entries(catMap).sort((a,b)=>b[1]-a[1])[0];
    
    if(topCat) {
        list.insertAdjacentHTML('beforeend', `<li>Estás gastando la mayor parte en <strong>${topCat[0]}</strong> (${fmtMoney(topCat[1])} este mes).</li>`);
    } else {
        list.insertAdjacentHTML('beforeend', `<li>No hay grandes consumos registrados este mes todavía.</li>`);
    }

    // 2. Ahorro
    const ingrTot = mesActual.filter(t=>t.tipo==='ingreso').reduce((ac,t)=>ac+(parseFloat(t.monto) || 0), 0);
    const gastTot = gastosMesActual.reduce((ac,t)=>ac+(parseFloat(t.monto) || 0), 0);
    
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
        showToast("No hay transacciones para exportar.", "info");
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
    const { error } = await supabaseClient.from('transactions').delete().eq('id', id);
    if(error) {
        showToast("Error al eliminar la transacción.", "error");
    } else {
        showToast("Transacción eliminada correctamente.", "info");
        await reloadData();
    }
};

window.deleteAllTrx = async () => {
    if(!APP_STATE.userId) return;
    if(!confirm("\u26A0\uFE0F ¿Estás COMPLETAMENTE SEGURO de querer borrar TODOS tus ingresos y gastos? Esta acción no se puede deshacer.")) return;
    
    // Delete all transactions where user_id matches the current user
    const { error } = await supabaseClient.from('transactions').delete().eq('user_id', APP_STATE.userId);
    if(error) {
        showToast("Error al borrar el historial.", "error");
    } else {
        showToast("Historial borrado por completo.", "info");
        await reloadData();
    }
};

window.deleteGoal = async (id) => {
    if(!confirm("¿Eliminar meta?")) return;
    const { error } = await supabaseClient.from('goals').delete().eq('id', id);
    if(error) {
        showToast("Error al eliminar la meta.", "error");
    } else {
        showToast("Meta eliminada.", "info");
        await reloadData();
    }
};

window.addFundsGoal = async (id) => {
    if(!APP_STATE.userId) return;
    const g = APP_STATE.goals.find(x => x.id === id);
    if(!g) return;
    
    const val = prompt(`Ingresa el monto a sumar para la meta "${g.nombre_meta}":`);
    if(val !== null) {
        const amount = parseFloat(val);
        if(!isNaN(amount) && amount > 0) {
            const current = parseFloat(g.monto_actual);
            const newTotal = current + amount;
            
            const { error } = await supabaseClient
                .from('goals')
                .update({ monto_actual: newTotal })
                .eq('id', id);
                
            if(error) {
                showToast("Error al sumar ahorro: " + error.message, "error");
            } else {
                showToast(`Se sumaron ${fmtMoney(amount)} a tu meta.`, "success");
                await reloadData();
            }
        } else {
            showToast("Hubo un problema registrando el movimiento.", "error");
        }
    }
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

        const fechaSrt = g.fecha_limite ? `<p style="font-size: 0.8rem; margin-top: 0.5rem; color:var(--text-muted)">\u23F3 Fecha límite: ${g.fecha_limite}</p>` : '';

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
                    <button class="btn-primary" onclick="addFundsGoal('${g.id}')">Añadir Fondos</button>
                    <button class="btn-secondary" onclick="deleteGoal('${g.id}')">Eliminar</button>
                </div>
            </div>
        `);
    });
}

// Custom Toast Notification System
window.showToast = function(message, type = "info") {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    // Select Icon based on type
    let icon = "\u2139\uFE0F";
    if (type === "success") icon = "\u2705";
    if (type === "error") icon = "\u274C";

    toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
    
    container.appendChild(toast);

    // Auto remove after 4.5 seconds
    setTimeout(() => {
        toast.style.animation = "slideOut 0.3s ease-in forwards";
        setTimeout(() => {
            if (toast.parentElement) {
                toast.parentElement.removeChild(toast);
            }
        }, 300);
    }, 4500);
};
