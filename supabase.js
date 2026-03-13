// Configuración local del cliente Supabase usando la Pubkey y el ID que obtuve del proyecto
const SUPABASE_URL = 'https://txaskjwmkpjvrpupngmj.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR4YXNrandta3BqdnJwdXBuZ21qIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMxOTMwOTQsImV4cCI6MjA4ODc2OTA5NH0.SIsBGhq3QQsYoaJrGlmuvnwyor58NeFGR4JhQFiS6iM';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Global State
const APP_STATE = {
    userId: localStorage.getItem('finance_user_id'),
    userName: localStorage.getItem('finance_user_name'),
    transactions: [],
    goals: []
};

// Check authentication
function requireAuth() {
    if (!APP_STATE.userId && !window.location.href.includes('login') && !window.location.href.includes('index')) {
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
        
    if(!resTrx.error) APP_STATE.transactions = resTrx.data;

    // Fetch Goals
    const resGoals = await supabaseClient
        .from('goals')
        .select('*')
        .eq('user_id', APP_STATE.userId);
        
    if(!resGoals.error) APP_STATE.goals = resGoals.data;
}

// Basic formater
const fmtMoney = (val) => {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' }).format(val);
};

requireAuth();
