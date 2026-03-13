let pieChartInstance = null;
let barChartInstance = null;
let lineChartInstance = null;

function renderCharts() {
    // Solo renderizar si estamos en dashboard.html (existen los canvas)
    if (!document.getElementById('pieChart')) return;
    
    const trxs = APP_STATE.transactions;
    
    // 1. Datos para Pie Chart (Distribución de gastos por categoría)
    const gastos = trxs.filter(t => t.tipo === 'gasto');
    const catMap = {};
    gastos.forEach(g => {
        catMap[g.categoria] = (catMap[g.categoria] || 0) + parseFloat(g.monto);
    });
    
    const pieLabels = Object.keys(catMap);
    const pieData = Object.values(catMap);

    // 2. Datos para Bar Chart (Gastos por mes)
    // Agrupar por YYYY-MM
    const mesMap = {};
    trxs.forEach(t => {
        const mes = t.fecha.substring(0, 7); // yyyy-mm
        if(!mesMap[mes]) mesMap[mes] = { ingreso: 0, gasto: 0 };
        mesMap[mes][t.tipo] += parseFloat(t.monto);
    });
    
    const barLabels = Object.keys(mesMap).sort();
    const barIngresos = barLabels.map(m => mesMap[m].ingreso);
    const barGastos = barLabels.map(m => mesMap[m].gasto);

    // 3. Datos para Line Chart (Evolución de balance a lo largo del tiempo)
    // Ordenar cronológicamente (antiguo a nuevo)
    const trxsAsc = [...trxs].sort((a,b) => new Date(a.fecha) - new Date(b.fecha));
    let balanceActual = 0;
    const lineLabels = [];
    const lineData = [];

    trxsAsc.forEach(t => {
        const v = parseFloat(t.monto);
        if (t.tipo === 'ingreso') balanceActual += v;
        else balanceActual -= v;
        
        lineLabels.push(t.fecha);
        lineData.push(balanceActual);
    });

    // Render Pie
    const ctxPie = document.getElementById('pieChart').getContext('2d');
    if (pieChartInstance) pieChartInstance.destroy();
    pieChartInstance = new Chart(ctxPie, {
        type: 'doughnut',
        data: {
            labels: pieLabels.length ? pieLabels : ['Sin datos'],
            datasets: [{
                data: pieData.length ? pieData : [1],
                backgroundColor: ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4'],
                borderWidth: 0
            }]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });

    // Render Bar
    const ctxBar = document.getElementById('barChart').getContext('2d');
    if (barChartInstance) barChartInstance.destroy();
    barChartInstance = new Chart(ctxBar, {
        type: 'bar',
        data: {
            labels: barLabels.length ? barLabels : ['Mes Actual'],
            datasets: [
                { label: 'Ingresos', data: barLabels.length ? barIngresos : [0], backgroundColor: '#10b981' },
                { label: 'Gastos', data: barLabels.length ? barGastos : [0], backgroundColor: '#ef4444' }
            ]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });

    // Render Line
    const ctxLine = document.getElementById('lineChart').getContext('2d');
    if (lineChartInstance) lineChartInstance.destroy();
    lineChartInstance = new Chart(ctxLine, {
        type: 'line',
        data: {
            labels: lineLabels.length ? lineLabels : ['Inicio'],
            datasets: [{
                label: 'Balance Total',
                data: lineLabels.length ? lineData : [0],
                borderColor: '#4f46e5',
                backgroundColor: 'rgba(79, 70, 229, 0.1)',
                fill: true,
                tension: 0.3
            }]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });
}

function updateChartTheme(isDark) {
    const textColor = isDark ? '#f8fafc' : '#6b7280';
    const gridColor = isDark ? '#334155' : '#e5e7eb';
    
    Chart.defaults.color = textColor;
    Chart.defaults.scale.grid.color = gridColor;

    if (pieChartInstance) pieChartInstance.update();
    if (barChartInstance) barChartInstance.update();
    if (lineChartInstance) lineChartInstance.update();
}
