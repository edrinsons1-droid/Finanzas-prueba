// ecosystem.js - DAP and Social Networking Logic
// This script runs alongside app.js and charts.js

let currentDapProcess = null;
let currentChatFriend = null;

// ==========================================
// 1. DAP LOGIC (Analítico de Procesos)
// ==========================================

const dapListSection = document.getElementById('dap-list-section');
const dapEditorSection = document.getElementById('dap-editor-section');
const formDapProcess = document.getElementById('form-dap-process');
const formDapActivity = document.getElementById('form-dap-activity');
const btnCloseDap = document.getElementById('btn-close-dap');
const dapProcessesContainer = document.getElementById('dap-processes-container');
const dapTableBody = document.getElementById('dap-table-body');
const dapStatsContainer = document.getElementById('dap-stats-container');
const btnShareDap = document.getElementById('btn-share-dap');

let dapChartInstance = null;

async function loadDapProcesses() {
    if (!userId) { console.error("Usuario no autenticado"); return; }
    try {
        const { data, error } = await supabaseClient
            .from('dap_processes')
            .select('*')
            .eq('user_id', userId)
            .order('fecha_creacion', { ascending: false });

        if (error) throw error;
        renderDapProcesses(data || []);
    } catch (error) {
        showToast(error.message, 'error');
    }
}

function renderDapProcesses(processes) {
    if (processes.length === 0) {
        dapProcessesContainer.innerHTML = '<p style="color:var(--text-muted); width:100%;">No has creado ningún proceso aún.</p>';
        return;
    }

    dapProcessesContainer.innerHTML = processes.map(p => `
        <div class="card" style="width: 280px; cursor: pointer; border: 1px solid var(--border-color); position:relative;" onclick="openDapEditor('${p.id}', '${p.nombre_proceso}')">
            <h4 style="margin-bottom:0.5rem; color:var(--primary-color);">${p.nombre_proceso}</h4>
            <p style="font-size:0.8rem; color:var(--text-muted);">Creado: ${new Date(p.fecha_creacion).toLocaleDateString()}</p>
            <button onclick="event.stopPropagation(); deleteDapProcess('${p.id}')" style="position:absolute; top:1rem; right:1rem; background:transparent; border:none; color:var(--danger-color); cursor:pointer;">\uD83D\uDDD1\uFE0F</button>
        </div>
    `).join('');
}

formDapProcess?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!userId) return;
    const nombre = document.getElementById('dap-nombre-proceso').value;
    
    try {
        const { data, error } = await supabaseClient
            .from('dap_processes')
            .insert([{ user_id: userId, nombre_proceso: nombre }])
            .select();
            
        if (error) throw error;
        showToast('Proceso DAP creado', 'success');
        document.getElementById('dap-nombre-proceso').value = '';
        loadDapProcesses();
        if (data && data.length > 0) {
            openDapEditor(data[0].id, data[0].nombre_proceso);
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
});

async function deleteDapProcess(id) {
    if (!confirm('¿Seguro de eliminar este proceso?')) return;
    try {
        const { error } = await supabaseClient.from('dap_processes').delete().eq('id', id);
        if (error) throw error;
        showToast('Proceso eliminado', 'success');
        if (currentDapProcess?.id === id) closeDapEditor();
        loadDapProcesses();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function openDapEditor(id, name) {
    currentDapProcess = { id, name };
    document.getElementById('dap-editor-title').textContent = `Proceso: ${name}`;
    dapEditorSection.style.display = 'block';
    
    // Smooth scroll
    dapEditorSection.scrollIntoView({ behavior: 'smooth' });
    
    await loadDapActivities(id);
}

function closeDapEditor() {
    currentDapProcess = null;
    dapEditorSection.style.display = 'none';
}

btnCloseDap?.addEventListener('click', closeDapEditor);

async function loadDapActivities(processId) {
    try {
        const { data, error } = await supabaseClient
            .from('dap_activities')
            .select('*')
            .eq('process_id', processId)
            .order('orden', { ascending: true });
            
        if (error) throw error;
        renderDapTable(data || []);
    } catch (error) {
        showToast(error.message, 'error');
    }
}

function getBgClassForType(tipo) {
    switch(tipo) {
        case 'Operación': return 'type-op';
        case 'Inspección': return 'type-ins';
        case 'Transporte': return 'type-trans';
        case 'Demora': return 'type-dem';
        case 'Almacenamiento': return 'type-alm';
        default: return '';
    }
}
function getIconForType(tipo) {
    switch(tipo) {
        case 'Operación': return '○';
        case 'Inspección': return '□';
        case 'Transporte': return '→';
        case 'Demora': return 'D';
        case 'Almacenamiento': return '∇';
        default: return '';
    }
}

function renderDapTable(activities) {
    if(activities.length === 0) {
        dapTableBody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">Sin actividades aún.</td></tr>';
        renderDapStats([]);
        return;
    }

    let html = '';
    activities.forEach((act, idx) => {
        const typeClass = getBgClassForType(act.tipo);
        const icon = getIconForType(act.tipo);
        html += `
            <tr>
                <td>${idx + 1}</td>
                <td><strong>${act.actividad}</strong></td>
                <td>
                    <div style="display:flex; align-items:center;">
                        <span class="type-icon ${typeClass}">${icon}</span>
                        ${act.tipo}
                    </div>
                </td>
                <td>${act.tiempo} min</td>
                <td style="color:var(--text-muted);">${act.observacion || '-'}</td>
                <td style="display:flex; gap:0.2rem; align-items:center;">
                    <button class="btn-secondary" style="padding:0.2rem 0.5rem;" onclick="moveDapActivity('${act.id}', 'up')" title="Subir" ${idx === 0 ? 'disabled' : ''}>\\u2B06\\uFE0F</button>
                    <button class="btn-secondary" style="padding:0.2rem 0.5rem;" onclick="moveDapActivity('${act.id}', 'down')" title="Bajar" ${idx === activities.length - 1 ? 'disabled' : ''}>\\u2B07\\uFE0F</button>
                    <button class="btn-secondary" style="color:var(--danger-color); border-color:transparent; padding:0.2rem;" onclick="deleteDapActivity('${act.id}')">Eliminar</button>
                </td>
            </tr>
        `;
    });
    dapTableBody.innerHTML = html;
    renderDapStats(activities);
}

formDapActivity?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentDapProcess) return;

    const actividad = document.getElementById('dap-act-nombre').value;
    const tipo = document.getElementById('dap-act-tipo').value;
    const tiempo = parseInt(document.getElementById('dap-act-tiempo').value);
    const observacion = document.getElementById('dap-act-obs').value;

    try {
        const { error } = await supabaseClient.from('dap_activities').insert([{
            process_id: currentDapProcess.id,
            actividad, tipo, tiempo, observacion, orden: Date.now()
        }]);
        if (error) throw error;
        
        showToast('Actividad añadida', 'success');
        formDapActivity.reset();
        document.getElementById('dap-act-tiempo').value = 0;
        loadDapActivities(currentDapProcess.id);
    } catch (err) {
        showToast(err.message, 'error');
    }
});

async function deleteDapActivity(id) {
    try {
        const { error } = await supabaseClient.from('dap_activities').delete().eq('id', id);
        if (error) throw error;
        showToast('Actividad eliminada', 'success');
        if(currentDapProcess) loadDapActivities(currentDapProcess.id);
    } catch (err) {
        showToast(err.message, 'error');
    }
}

window.moveDapActivity = async (id, direction) => {
    if (!currentDapProcess) return;
    try {
        const { data: acts, error } = await supabaseClient
            .from('dap_activities')
            .select('*')
            .eq('process_id', currentDapProcess.id)
            .order('orden', { ascending: true });
        if (error) throw error;
        
        const idx = acts.findIndex(a => a.id === id);
        if (idx === -1) return;
        
        if (direction === 'up' && idx > 0) {
            const temp = acts[idx].orden;
            acts[idx].orden = acts[idx-1].orden;
            acts[idx-1].orden = temp;
            
            await supabaseClient.from('dap_activities').update({orden: acts[idx].orden}).eq('id', acts[idx].id);
            await supabaseClient.from('dap_activities').update({orden: acts[idx-1].orden}).eq('id', acts[idx-1].id);
        } else if (direction === 'down' && idx < acts.length - 1) {
            const temp = acts[idx].orden;
            acts[idx].orden = acts[idx+1].orden;
            acts[idx+1].orden = temp;
            
            await supabaseClient.from('dap_activities').update({orden: acts[idx].orden}).eq('id', acts[idx].id);
            await supabaseClient.from('dap_activities').update({orden: acts[idx+1].orden}).eq('id', acts[idx+1].id);
        }
        loadDapActivities(currentDapProcess.id);
    } catch (err) {
        showToast(err.message, 'error');
    }
};

function renderDapFlow(activities) {
    const flowContainer = document.getElementById('dap-flow-container');
    if (!flowContainer) return;

    if (activities.length === 0) {
        flowContainer.innerHTML = '';
        return;
    }

    let html = '<div class="dap-flow">';
    activities.forEach((act, idx) => {
        const typeClass = getBgClassForType(act.tipo);
        const icon = getIconForType(act.tipo);
        
        html += `
            <div class="dap-flow-card" title="${act.actividad} (${act.tiempo} min)">
                <span class="type-icon ${typeClass}" style="width:20px; height:20px; font-size:0.8rem; margin-right:0.4rem;">${icon}</span>
                <span>${act.tipo}</span>
            </div>
        `;
        
        if (idx < activities.length - 1) {
            html += '<div style="color:var(--text-muted); font-weight:bold;">\\u2794</div>';
        }
    });
    html += '</div>';
    flowContainer.innerHTML = html;
}

function renderDapStats(activities) {
    let stats = { 'Operación': {count:0, time:0}, 'Inspección': {count:0, time:0}, 'Transporte': {count:0, time:0}, 'Demora': {count:0, time:0}, 'Almacenamiento': {count:0, time:0} };
    let totalTime = 0;

    activities.forEach(a => {
        if(stats[a.tipo]) {
            stats[a.tipo].count++;
            stats[a.tipo].time += a.tiempo;
            totalTime += a.tiempo;
        }
    });

    dapStatsContainer.innerHTML = `
        <div class="kpi-card" style="border-left: 4px solid #166534;"><p>Operaciones</p><h2>${stats['Operación'].count} <span style="font-size:0.9rem;color:var(--text-muted);">(${stats['Operación'].time}m)</span></h2></div>
        <div class="kpi-card" style="border-left: 4px solid #1e40af;"><p>Inspecciones</p><h2>${stats['Inspección'].count} <span style="font-size:0.9rem;color:var(--text-muted);">(${stats['Inspección'].time}m)</span></h2></div>
        <div class="kpi-card" style="border-left: 4px solid #854d0e;"><p>Transportes</p><h2>${stats['Transporte'].count} <span style="font-size:0.9rem;color:var(--text-muted);">(${stats['Transporte'].time}m)</span></h2></div>
        <div class="kpi-card" style="border-left: 4px solid #991b1b;"><p>Demoras</p><h2>${stats['Demora'].count} <span style="font-size:0.9rem;color:var(--text-muted);">(${stats['Demora'].time}m)</span></h2></div>
        <div class="kpi-card" style="border-left: 4px solid #6b21a8;"><p>Almacenes</p><h2>${stats['Almacenamiento'].count} <span style="font-size:0.9rem;color:var(--text-muted);">(${stats['Almacenamiento'].time}m)</span></h2></div>
        <div class="kpi-card" style="background:var(--primary-color); color:white;"><p style="color:rgba(255,255,255,0.8);">Tiempo Total</p><h2 style="color:white;">${totalTime} min</h2></div>
    `;

    updateDapChart(stats);
    renderDapFlow(activities);
}

function updateDapChart(stats) {
    const ctx = document.getElementById('dapChart')?.getContext('2d');
    if(!ctx) return;

    if(dapChartInstance) { dapChartInstance.destroy(); }

    const isDark = document.body.classList.contains('dark-theme');
    const textColor = isDark ? '#f8fafc' : '#111827';
    
    Chart.defaults.color = textColor;
    Chart.defaults.font.family = "'Inter', sans-serif";

    dapChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Operación', 'Inspección', 'Transporte', 'Demora', 'Almacenamiento'],
            datasets: [
                {
                    label: 'Cantidad',
                    data: [stats['Operación'].count, stats['Inspección'].count, stats['Transporte'].count, stats['Demora'].count, stats['Almacenamiento'].count],
                    backgroundColor: ['#22c55e', '#3b82f6', '#eab308', '#ef4444', '#a855f7'],
                    yAxisID: 'y'
                },
                {
                    label: 'Tiempo (min)',
                    data: [stats['Operación'].time, stats['Inspección'].time, stats['Transporte'].time, stats['Demora'].time, stats['Almacenamiento'].time],
                    backgroundColor: 'rgba(79, 70, 229, 0.5)',
                    borderColor: 'rgba(79, 70, 229, 1)',
                    borderWidth: 2,
                    type: 'line',
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: { type: 'linear', display: true, position: 'left', title: {display:true, text:'Cantidad'} },
                y1: { type: 'linear', display: true, position: 'right', grid:{drawOnChartArea:false}, title:{display:true, text:'Tiempo (min)'} }
            }
        }
    });
}


// ==========================================
// 2. SOCIAL Y CHAT LOGIC
// ==========================================

const searchUserInput = document.getElementById('search-user-input');
const btnSearchUser = document.getElementById('btn-search-user');
const searchResultsContainer = document.getElementById('search-results-container');
const friendRequestsContainer = document.getElementById('friend-requests-container');
const friendsListContainer = document.getElementById('friends-list-container');
const chatFriendsList = document.getElementById('chat-friends-list');

const chatAreaContainer = document.getElementById('chat-area-container');
const chatEmptyState = document.getElementById('chat-empty-state');
const chatActiveName = document.getElementById('chat-active-name');
const chatMessagesContainer = document.getElementById('chat-messages-container');
const chatInputMsg = document.getElementById('chat-input-msg');
const btnChatSend = document.getElementById('btn-chat-send');

// Buscar usuarios en la tabla pública
btnSearchUser?.addEventListener('click', async () => {
    const term = searchUserInput.value.trim();
    if(!term) return;

    try {
        const { data, error } = await supabaseClient
            .from('users')
            .select('id, nombre, email')
            .neq('id', userId)
            .or(`nombre.ilike.%${term}%,email.ilike.%${term}%`);

        if (error) throw error;
        
        if (data.length === 0) {
            searchResultsContainer.innerHTML = '<p class="text-muted">No se encontraron usuarios.</p>';
            return;
        }

        searchResultsContainer.innerHTML = data.map(u => `
            <div class="friend-item" style="background:var(--bg-color); border:1px solid var(--border-color);">
                <div style="display:flex; align-items:center; gap:0.8rem;">
                    <div class="friend-avatar">${u.nombre.charAt(0).toUpperCase()}</div>
                    <div>
                        <p style="font-weight:600; font-size:0.9rem;">${u.nombre}</p>
                        <p style="font-size:0.75rem; color:var(--text-muted);">${u.email}</p>
                    </div>
                </div>
                <button class="btn-primary" style="padding:0.4rem 0.8rem; font-size:0.8rem;" onclick="sendFriendRequest('${u.id}')">Añadir</button>
            </div>
        `).join('');

    } catch (err) {
        showToast(err.message, 'error');
    }
});

async function sendFriendRequest(targetId) {
    if (!userId) { console.error("Usuario no autenticado"); return; }
    try {
        const { error } = await supabaseClient
            .from('friends')
            .insert([{ user_id_1: userId, user_id_2: targetId, requester_id: userId, status: 'pending' }]);
        
        if (error) {
            // Error code 23505 usually means unique constraint violated (already requested/friends)
            if (error.code === '23505') throw new Error('Ya existe una solicitud o amistad con este usuario.');
            throw error;
        }
        
        // Simular notificación interna al target
        await supabaseClient.from('internal_notifications').insert([{
            user_id: targetId,
            sender_id: userId,
            type: 'friend_request',
            content: 'Te ha enviado una solicitud de amistad.'
        }]);

        showToast('Solicitud enviada', 'success');
        searchUserInput.value = '';
        searchResultsContainer.innerHTML = '';
        loadFriendRequests();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function loadFriendRequests() {
    if(!userId) { console.error("Usuario no autenticado"); return; }
    try {
        // Find where I am user_id_2 OR user_id_1 and the requester IS NOT me, status = pending
        const { data, error } = await supabaseClient
            .from('friends')
            .select('id, status, requester_id, users!friends_requester_id_fkey(id, nombre, email)')
            .eq('status', 'pending')
            .or(`and(user_id_1.eq.${userId},requester_id.neq.${userId}),and(user_id_2.eq.${userId},requester_id.neq.${userId})`);

        if (error) throw error;

        if (data.length === 0) {
            friendRequestsContainer.innerHTML = '<p class="text-muted">No tienes solicitudes pendientes.</p>';
            return;
        }

        friendRequestsContainer.innerHTML = data.map(req => `
            <div class="card" style="padding:1rem; display:flex; justify-content:space-between; align-items:center;">
                <div style="display:flex; align-items:center; gap:0.8rem;">
                    <div class="friend-avatar" style="background:#f59e0b;">${req.users.nombre.charAt(0).toUpperCase()}</div>
                    <div>
                        <p style="font-weight:600; font-size:0.9rem;">${req.users.nombre}</p>
                        <p style="font-size:0.75rem; color:var(--text-muted);">Quiere ser tu amigo</p>
                    </div>
                </div>
                <div style="display:flex; gap:0.5rem;">
                    <button class="btn-primary" style="background:var(--success-color); padding:0.4rem 0.6rem;" onclick="respondFriendRequest('${req.id}', 'accepted')">\u1327</button>
                    <button class="btn-primary" style="background:var(--danger-color); padding:0.4rem 0.6rem;" onclick="respondFriendRequest('${req.id}', 'rejected')">\u1727</button>
                </div>
            </div>
        `).join('');

    } catch (err) {
        console.error("Error loading specific requests", err);
    }
}

async function respondFriendRequest(friendshipId, newStatus) {
    if (!userId) { console.error("Usuario no autenticado"); return; }
    try {
        const { error } = await supabaseClient.from('friends').update({ status: newStatus }).eq('id', friendshipId);
        if(error) throw error;
        showToast(newStatus === 'accepted' ? 'Amistad aceptada' : 'Solicitud rechazada', 'success');
        loadFriendRequests();
        loadFriends();
    } catch(err) {
         showToast(err.message, 'error');
    }
}

async function loadFriends() {
    if(!userId) { console.error("Usuario no autenticado"); return; }
    try {
        // En supabase, soy user_id_1 o user_id_2 y status='accepted'
        const { data: data1, error: err1 } = await supabaseClient
            .from('friends')
            .select('user_id_2, status, users!friends_user_id_2_fkey(id, nombre, email)')
            .eq('user_id_1', userId)
            .eq('status', 'accepted');
            
        const { data: data2, error: err2 } = await supabaseClient
            .from('friends')
            .select('user_id_1, status, users!friends_user_id_1_fkey(id, nombre, email)')
            .eq('user_id_2', userId)
            .eq('status', 'accepted');

        if(err1 || err2) throw (err1 || err2);

        // Mezclar
        const allFriends = [
            ...(data1 || []).map(f => f.users),
            ...(data2 || []).map(f => f.users)
        ];

        renderFriendsList(allFriends);
        renderChatSidebar(allFriends);
    } catch(err) {
        console.error(err);
    }
}

function renderFriendsList(friends) {
    if(friends.length === 0) {
        friendsListContainer.innerHTML = '<p class="text-muted">Aún no tienes amigos. ¡Busca algunos arriba!</p>';
        return;
    }
    friendsListContainer.innerHTML = friends.map(f => `
        <div class="friend-item" onclick="openChatWith('${f.id}', '${f.nombre}')">
            <div style="display:flex; align-items:center; gap:0.8rem;">
                <div class="friend-avatar" style="background:#10b981;">${f.nombre.charAt(0).toUpperCase()}</div>
                <div>
                    <p style="font-weight:600; font-size:0.9rem;">${f.nombre}</p>
                    <p style="font-size:0.75rem; color:var(--text-muted);">${f.email}</p>
                </div>
            </div>
            <span style="font-size:1.2rem; color:var(--primary-color);">\u3DD8\uACDC</span>
        </div>
    `).join('');
}

function renderChatSidebar(friends) {
    if(friends.length === 0) {
        chatFriendsList.innerHTML = '<p class="text-muted">Agrega amigos para chatear.</p>';
        return;
    }
    chatFriendsList.innerHTML = friends.map(f => `
        <div class="friend-item" onclick="openChatWith('${f.id}', '${f.nombre}')">
            <div style="display:flex; align-items:center; gap:0.6rem;">
                <div class="friend-avatar" style="width:30px; height:30px; font-size:0.8rem;">${f.nombre.charAt(0).toUpperCase()}</div>
                <p style="font-weight:500; font-size:0.9rem;">${f.nombre}</p>
            </div>
        </div>
    `).join('');
}

let chatSubscription = null;

function openChatWith(friendId, friendName) {
    // Switch UI tab automatically
    document.querySelector('[data-section="sec-chat"]').click();
    
    currentChatFriend = { id: friendId, name: friendName };
    chatEmptyState.style.display = 'none';
    chatAreaContainer.style.display = 'flex';
    chatActiveName.textContent = friendName;
    
    loadChatMessages();

    // Subscribe to realtime messages if using Supabase Realtime (Fallbacks to polling if not configured for realtime)
    if(chatSubscription) supabaseClient.removeChannel(chatSubscription);
    
    chatSubscription = supabaseClient.channel('custom-all-channel')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages' },
        (payload) => {
          // If the message is part of this chat window, append it
          const msg = payload.new;
          if(
              (msg.sender_id === userId && msg.receiver_id === friendId) ||
              (msg.sender_id === friendId && msg.receiver_id === userId)
          ) {
              loadChatMessages(); // Quick reload (can be optimized to memory append)
          }
        }
      )
      .subscribe();
}

async function loadChatMessages() {
    if(!userId || !currentChatFriend) { console.error("Usuario no autenticado o no hay chat seleccionado"); return; }
    try {
        const { data, error } = await supabaseClient
            .from('chat_messages')
            .select('*')
            .or(`and(sender_id.eq.${userId},receiver_id.eq.${currentChatFriend.id}),and(sender_id.eq.${currentChatFriend.id},receiver_id.eq.${userId})`)
            .order('created_at', { ascending: true });
            
        if(error) throw error;
        
        chatMessagesContainer.innerHTML = data.map(m => {
            const isMe = m.sender_id === userId;
            const alignClass = isMe ? 'msg-sent' : 'msg-received';
            
            // Format time
            const time = new Date(m.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
            
            // Attachment handling visually
            let attachHtml = '';
            if(m.attachment_type === 'dap') attachHtml = `<div style="background:rgba(255,255,255,0.2); padding:0.5rem; border-radius:8px; margin-bottom:0.5rem; font-size:0.8rem;">\u3DD8\uCADC Un proceso DAP ha sido compartido.</div>`;
            else if(m.attachment_type === 'report') attachHtml = `<div style="background:rgba(255,255,255,0.2); padding:0.5rem; border-radius:8px; margin-bottom:0.5rem; font-size:0.8rem;">\u3DD8\uC8DC Un reporte ha sido compartido.</div>`;

            return `
                <div class="message-bubble ${alignClass}">
                    ${attachHtml}
                    <div>${m.message || ''}</div>
                    <div style="font-size:0.65rem; opacity:0.7; text-align:right; margin-top:0.3rem;">${time}</div>
                </div>
            `;
        }).join('');
        
        // Scroll to bottom
        chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
        
    } catch(err) {
        console.error(err);
    }
}

btnChatSend?.addEventListener('click', async () => {
    if(!userId || !currentChatFriend) { console.error("Usuario no autenticado"); return; }
    const msg = chatInputMsg.value.trim();
    if(!msg) return;
    
    try {
        const { error } = await supabaseClient.from('chat_messages').insert([{
            sender_id: userId,
            receiver_id: currentChatFriend.id,
            message: msg
        }]);
        
        if(error) throw error;
        
        // Also fire notification
        await supabaseClient.from('internal_notifications').insert([{
            user_id: currentChatFriend.id,
            sender_id: userId,
            type: 'chat_message',
            content: 'Te ha enviado un mensaje.'
        }]);

        chatInputMsg.value = '';
        loadChatMessages(); // Trigger local immediately
    } catch(err) {
        showToast(err.message, 'error');
    }
});
chatInputMsg?.addEventListener('keypress', (e) => {
    if(e.key === 'Enter') btnChatSend.click();
});


// ==========================================
// 3. COMPARTIR (SHARE MODAL) LOGIC
// ==========================================

const shareModal = document.getElementById('share-modal');
const closeShareModalBtn = document.getElementById('close-share-modal');
const shareItemName = document.getElementById('share-item-name');
const btnShareWhatsapp = document.getElementById('share-whatsapp');
const btnShareEmail = document.getElementById('share-email');
const btnShareInternal = document.getElementById('share-internal');

let currentShareItem = null; // { type: 'dap', id: '..', name: '..', data: {} }

btnShareDap?.addEventListener('click', () => {
    if(!currentDapProcess) return;
    currentShareItem = {
        type: 'dap',
        id: currentDapProcess.id,
        name: `DAP: ${currentDapProcess.name}`
    };
    shareItemName.textContent = currentShareItem.name;
    shareModal.style.display = 'flex';
});

closeShareModalBtn?.addEventListener('click', () => {
    shareModal.style.display = 'none';
    currentShareItem = null;
});

btnShareWhatsapp?.addEventListener('click', async () => {
    if(!currentShareItem) return;
    
    // Generar reporte resumido texto
    let text = "¡Hola! Te comparto esta información desde mi Finance App:%0A%0A";
    
    if(currentShareItem.type === 'dap') {
        text += `\u3DD8\uCADC *Análisis de Proceso: ${currentShareItem.name.replace('DAP: ','')}*%0A`;
        // Intentar obtener totales
        if(dapStatsContainer.innerText) {
            text += "Resumen de Tiempos:%0A" + dapStatsContainer.innerText.replace(/\n\n/g,'%0A').replace(/\n/g, ' - ') + "%0A";
        }
        text += "%0A¡Ingresa a la app para ver el interactivo completo!";
    }
    
    window.open(`https://wa.me/?text=${text}`, '_blank');
});

btnShareEmail?.addEventListener('click', () => {
    if(!currentShareItem) return;
    const subject = encodeURIComponent("Compartido desde Finance App");
    let body = encodeURIComponent(`Hola,\n\nTe comparto el siguiente documento: ${currentShareItem.name}\n\nIngresa a la plataforma para verlo.`);
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
});

btnShareInternal?.addEventListener('click', async () => {
    if(!currentShareItem) return;
    if(!currentChatFriend) {
        shareModal.style.display = 'none';
        showToast("Primero selecciona un amigo en el chat para compartir internamente.", "error");
        document.querySelector('[data-section="sec-chat"]').click();
        return;
    }
    
    try {
        const { error } = await supabaseClient.from('chat_messages').insert([{
            sender_id: userId,
            receiver_id: currentChatFriend.id,
            message: `Te comparto un recurso: ${currentShareItem.name}`,
            attachment_type: currentShareItem.type,
            attachment_id: currentShareItem.id
        }]);
        
        if(error) throw error;
        
        await supabaseClient.from('internal_notifications').insert([{
            user_id: currentChatFriend.id,
            sender_id: userId,
            type: 'share_dap',
            content: `Te ha compartido un proceso DAP: ${currentShareItem.name}.`
        }]);

        showToast("Compartido exitosamente en el chat", "success");
        shareModal.style.display = 'none';
        
        // Go to chat
        document.querySelector('[data-section="sec-chat"]').click();
        loadChatMessages();
    } catch(err) {
        showToast(err.message, "error");
    }
});

// Botón attachment de chat
document.getElementById('btn-chat-attach')?.addEventListener('click', () => {
    if(!currentChatFriend) return;
    // Si estuviéramos en un DAP, abrir modal, por ahora atajo:
    if(currentDapProcess) {
        btnShareDap.click();
    } else {
        showToast("Primero selecciona un reporte o proceso DAP para compartir", "error");
    }
});


