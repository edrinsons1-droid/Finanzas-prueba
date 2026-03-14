// Configuración local del cliente Supabase usando la Pubkey y el ID que obtuve del proyecto
const SUPABASE_URL = 'https://txaskjwmkpjvrpupngmj.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR4YXNrandta3BqdnJwdXBuZ21qIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMxOTMwOTQsImV4cCI6MjA4ODc2OTA5NH0.SIsBGhq3QQsYoaJrGlmuvnwyor58NeFGR4JhQFiS6iM';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let userId = null;

// Global State
const APP_STATE = {
    userId: null,
    userName: null,
    transactions: [],
    goals: []
};

async function initUser() {
    try {
        const { data, error } = await supabaseClient.auth.getUser();
        if (error || !data || !data.user) {
            console.warn("No active session or error fetching user:", error?.message);
            return; // userId remains null
        }
        
        const user = data.user;
        userId = user.id;
        APP_STATE.userId = user.id;
        APP_STATE.userName = localStorage.getItem('finance_user_name') || (user.email ? user.email.split('@')[0] : 'Usuario');
        
        // Ensure user exists in public.users to prevent Foreign Key constraint errors 
        // when inserting transactions, goals, etc.
        await supabaseClient.from('users').upsert([
            { 
                id: user.id, 
                email: user.email || '', 
                nombre: APP_STATE.userName,
                password: 'managed_by_auth' 
            }
        ], { onConflict: 'id' }).catch((err) => console.error("Error sync public.users:", err));
    } catch (criticalErr) {
        console.error("Critical error in initUser:", criticalErr);
    }
}

// Check authentication
function requireAuth() {
    if (!userId && !window.location.href.includes('login') && !window.location.href.includes('index')) {
        localStorage.removeItem('finance_user_id');
        localStorage.removeItem('finance_user_name');
        window.location.href = 'login.html';
    }
}

// Global functions exposed to app.js
async function loadUserData() {
    if(!APP_STATE.userId) return;
    
    // Fetch Transactions
    const resTrx = await supabaseClient
        .from('transactions')
        .select('*')
        .eq('user_id', APP_STATE.userId)
        .order('fecha', { ascending: false });
        
    if(!resTrx.error) APP_STATE.transactions = resTrx.data || [];

    // Fetch Goals
    const resGoals = await supabaseClient
        .from('goals')
        .select('*')
        .eq('user_id', APP_STATE.userId);
        
    if(!resGoals.error) APP_STATE.goals = resGoals.data || [];
}

// Basic formater
const fmtMoney = (val) => {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' }).format(val);
};

// requireAuth is called by app.js, DO NOT call it globally here or it causes a loop.
