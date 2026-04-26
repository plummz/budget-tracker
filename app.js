/**
 * Vault - Premium Budget Tracker
 * Main Application Logic
 */

// --- Authentication Module ---
const Auth = {
    // Target credentials (In a real app, these would be in the backend)
    // We store the hash of '120524'
    TARGET_USER: 'alalong',
    TARGET_HASH: 'f11d57da811ce1c1a66923f49d9b8a9d00160b25e4e45ca05983b2c2e4ff97e3', // SHA-256 of 120524

    async hashPassword(password) {
        const msgBuffer = new TextEncoder().encode(password);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    },

    async login(username, password) {
        const hash = await this.hashPassword(password);
        if (username === this.TARGET_USER && hash === this.TARGET_HASH) {
            localStorage.setItem('vault_auth', 'true');
            return true;
        }
        return false;
    },

    logout() {
        localStorage.removeItem('vault_auth');
        window.location.reload();
    },

    isAuthenticated() {
        return localStorage.getItem('vault_auth') === 'true';
    }
};

// --- Storage Module ---
const Store = {
    getTransactions() {
        return JSON.parse(localStorage.getItem('vault_transactions') || '[]');
    },
    saveTransaction(tx) {
        const txs = this.getTransactions();
        tx.id = Date.now().toString();
        txs.unshift(tx);
        localStorage.setItem('vault_transactions', JSON.stringify(txs));
        return tx;
    },
    deleteTransaction(id) {
        const txs = this.getTransactions().filter(t => t.id !== id);
        localStorage.setItem('vault_transactions', JSON.stringify(txs));
    },
    getProfile() {
        return JSON.parse(localStorage.getItem('vault_profile') || JSON.stringify({
            name: 'User',
            salary: 0,
            extra: 0,
            deductions: 0,
            budget: 0,
            avatar: null
        }));
    },
    saveProfile(profile) {
        localStorage.setItem('vault_profile', JSON.stringify(profile));
    }
};

// --- Image Processing Module ---
const ImageUtils = {
    compressImage(file, maxWidth = 800, quality = 0.8) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = event => {
                const img = new Image();
                img.src = event.target.result;
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    let width = img.width;
                    let height = img.height;

                    if (width > maxWidth) {
                        height = Math.round((height *= maxWidth / width));
                        width = maxWidth;
                    }

                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);
                    resolve(canvas.toDataURL('image/jpeg', quality));
                };
                img.onerror = error => reject(error);
            };
            reader.onerror = error => reject(error);
        });
    },

    applyFilters(imgSrc, brightness = 100, contrast = 100) {
        return new Promise((resolve) => {
            const img = new Image();
            img.src = imgSrc;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext('2d');
                ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/jpeg', 0.9));
            };
        });
    }
};

// --- UI & Application Logic ---
const App = {
    state: {
        currentTempImage: null,
        echartInstance: null,
        editTxId: null
    },

    init() {
        this.bindAuthEvents();
        
        if (Auth.isAuthenticated()) {
            this.showApp();
        } else {
            document.getElementById('login-screen').classList.add('active');
        }
    },

    showApp() {
        document.getElementById('login-screen').classList.remove('active');
        document.getElementById('app-screen').classList.remove('hidden');
        document.getElementById('app-screen').classList.add('active');
        
        this.loadProfile();
        this.bindNavEvents();
        this.bindFormEvents();
        this.bindFilterEvents();
        
        // Render initial view
        this.renderDashboard();
    },

    showToast(message, type = 'success') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        const icon = type === 'success' ? '<i class="fa-solid fa-check-circle"></i>' : '<i class="fa-solid fa-circle-exclamation"></i>';
        toast.innerHTML = `${icon} <span>${message}</span>`;
        
        container.appendChild(toast);
        
        setTimeout(() => {
            toast.style.animation = 'fadeOut 0.3s forwards';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    },

    formatCurrency(amount) {
        return new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(amount);
    },

    // --- Events Binding ---
    bindAuthEvents() {
        document.getElementById('login-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const user = document.getElementById('username').value;
            const pass = document.getElementById('password').value;
            const btn = e.target.querySelector('button');
            const originalText = btn.textContent;
            
            btn.textContent = 'Authenticating...';
            btn.disabled = true;

            if (await Auth.login(user, pass)) {
                this.showToast('Login successful!');
                this.showApp();
            } else {
                this.showToast('Invalid credentials.', 'error');
                btn.textContent = originalText;
                btn.disabled = false;
            }
        });

        document.getElementById('toggle-password').addEventListener('click', function() {
            const input = document.getElementById('password');
            if (input.type === 'password') {
                input.type = 'text';
                this.classList.replace('fa-eye', 'fa-eye-slash');
            } else {
                input.type = 'password';
                this.classList.replace('fa-eye-slash', 'fa-eye');
            }
        });

        document.getElementById('logout-btn').addEventListener('click', () => Auth.logout());
    },

    bindNavEvents() {
        const links = document.querySelectorAll('.nav-links li');
        links.forEach(link => {
            link.addEventListener('click', (e) => {
                links.forEach(l => l.classList.remove('active'));
                link.classList.add('active');
                
                const target = link.getAttribute('data-target');
                document.querySelectorAll('.view').forEach(v => {
                    v.classList.remove('active');
                    v.classList.add('hidden');
                });
                
                const viewEl = document.getElementById(`${target}-view`);
                viewEl.classList.remove('hidden');
                viewEl.classList.add('active');
                
                // Close sidebar on mobile after clicking
                if (window.innerWidth <= 768) {
                    document.querySelector('.sidebar').classList.remove('open');
                    document.getElementById('sidebar-overlay').classList.remove('active');
                }
                
                // Route specific updates
                if (target === 'dashboard') this.renderDashboard();
                if (target === 'transactions') this.renderTransactions();
                if (target === 'gallery') this.renderGallery();
                if (target === 'profile') this.populateProfileForm();
            });
        });
        
        // Mobile menu toggle
        const toggleBtn = document.getElementById('mobile-menu-toggle');
        const sidebar = document.querySelector('.sidebar');
        const overlay = document.getElementById('sidebar-overlay');
        
        if (toggleBtn) {
            toggleBtn.addEventListener('click', () => {
                sidebar.classList.add('open');
                overlay.classList.add('active');
            });
        }
        
        if (overlay) {
            overlay.addEventListener('click', () => {
                sidebar.classList.remove('open');
                overlay.classList.remove('active');
            });
        }
    },

    bindFormEvents() {
        // Add Expense Form
        document.getElementById('add-expense-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const tx = {
                amount: parseFloat(document.getElementById('exp-amount').value),
                date: document.getElementById('exp-date').value,
                category: document.getElementById('exp-category').value,
                notes: document.getElementById('exp-notes').value,
                receipt: this.state.currentTempImage
            };
            
            if (this.state.editTxId) {
                tx.id = this.state.editTxId;
                const txs = Store.getTransactions();
                const index = txs.findIndex(t => t.id === this.state.editTxId);
                if (index !== -1) {
                    txs[index] = tx;
                    localStorage.setItem('vault_transactions', JSON.stringify(txs));
                }
                this.showToast('Expense updated successfully!');
                this.state.editTxId = null;
                document.querySelector('#add-expense-view h1').textContent = 'Add New Expense';
                document.querySelector('#add-expense-view .subtitle').textContent = 'Track a new transaction';
            } else {
                Store.saveTransaction(tx);
                this.showToast('Expense added successfully!');
            }
            
            e.target.reset();
            this.clearReceiptPreview();
            
            // Go back to transactions or dashboard
            document.querySelector('[data-target="transactions"]').click();
        });

        // Receipt Upload & Enhancement
        const receiptInput = document.getElementById('exp-receipt');
        receiptInput.addEventListener('change', async (e) => {
            if (e.target.files && e.target.files[0]) {
                try {
                    const compressed = await ImageUtils.compressImage(e.target.files[0]);
                    this.state.currentTempImage = compressed;
                    this.updateReceiptPreview(compressed);
                    document.getElementById('enhancement-tools').style.display = 'block';
                } catch (err) {
                    this.showToast('Failed to process image', 'error');
                }
            }
        });

        const applyFilters = async () => {
            if (!this.state.currentTempImage) return;
            const b = document.getElementById('enhance-brightness').value;
            const c = document.getElementById('enhance-contrast').value;
            // Original compressed image is needed to apply filters repeatedly without degrading
            // But for simplicity, we apply to currentTempImage
            const preview = document.getElementById('receipt-preview');
            preview.style.filter = `brightness(${b}%) contrast(${c}%)`;
            
            // Actually save the filtered version when submitting
            const filteredData = await ImageUtils.applyFilters(this.state.currentTempImage, b, c);
            // We'll update the state with the filtered one just before save, or just store it now
            // For performance, let's keep it in the DOM filter and apply to canvas on save, 
            // or just apply it now. Let's apply it now.
            this.state.currentTempImage = filteredData; 
        };

        document.getElementById('enhance-brightness').addEventListener('change', applyFilters);
        document.getElementById('enhance-contrast').addEventListener('change', applyFilters);

        document.getElementById('remove-receipt').addEventListener('click', () => {
            this.clearReceiptPreview();
            receiptInput.value = '';
        });

        // Profile Form
        document.getElementById('profile-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const profile = Store.getProfile();
            profile.name = document.getElementById('prof-name').value;
            profile.salary = parseFloat(document.getElementById('prof-salary').value);
            profile.extra = parseFloat(document.getElementById('prof-extra').value) || 0;
            profile.deductions = parseFloat(document.getElementById('prof-deductions').value) || 0;
            profile.budget = parseFloat(document.getElementById('prof-budget').value);
            
            Store.saveProfile(profile);
            this.loadProfile();
            this.showToast('Profile updated successfully!');
            document.querySelector('[data-target="dashboard"]').click();
        });

        // Profile Avatar
        document.getElementById('profile-avatar').addEventListener('change', async (e) => {
            if (e.target.files && e.target.files[0]) {
                const compressed = await ImageUtils.compressImage(e.target.files[0], 200);
                const profile = Store.getProfile();
                profile.avatar = compressed;
                Store.saveProfile(profile);
                this.loadProfile();
                document.getElementById('profile-avatar-preview').src = compressed;
                this.showToast('Avatar updated!');
            }
        });

        // Modal close
        document.querySelector('.close-modal').addEventListener('click', () => {
            document.getElementById('image-modal').style.display = 'none';
        });
    },

    bindFilterEvents() {
        document.getElementById('dashboard-filter').addEventListener('change', () => this.renderDashboard());
        document.getElementById('tx-search').addEventListener('input', () => this.renderTransactions());
        document.getElementById('tx-category-filter').addEventListener('change', () => this.renderTransactions());
        document.getElementById('tx-time-filter').addEventListener('change', () => this.renderTransactions());
    },

    // --- UI Updaters ---
    updateReceiptPreview(src) {
        document.getElementById('receipt-preview').src = src;
        document.getElementById('receipt-preview').style.filter = 'none';
        document.getElementById('receipt-preview-container').style.display = 'block';
        document.querySelector('.upload-content').style.display = 'none';
    },
    
    clearReceiptPreview() {
        this.state.currentTempImage = null;
        document.getElementById('receipt-preview-container').style.display = 'none';
        document.querySelector('.upload-content').style.display = 'block';
        document.getElementById('enhancement-tools').style.display = 'none';
        document.getElementById('enhance-brightness').value = 100;
        document.getElementById('enhance-contrast').value = 100;
    },

    loadProfile() {
        const p = Store.getProfile();
        document.getElementById('nav-user-name').textContent = p.name || 'User';
        if (p.avatar) {
            document.getElementById('nav-avatar').src = p.avatar;
            document.getElementById('profile-avatar-preview').src = p.avatar;
        }
    },

    populateProfileForm() {
        const p = Store.getProfile();
        document.getElementById('prof-name').value = p.name || '';
        document.getElementById('prof-salary').value = p.salary || '';
        document.getElementById('prof-extra').value = p.extra || 0;
        document.getElementById('prof-deductions').value = p.deductions || 0;
        document.getElementById('prof-budget').value = p.budget || '';
    },

    // --- Core Renderers ---
    getFilteredTransactions(filterType, customTxs = null) {
        const txs = customTxs || Store.getTransactions();
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        
        return txs.filter(tx => {
            const txDate = new Date(tx.date);
            if (filterType === 'today') {
                return txDate >= today;
            } else if (filterType === 'this-week' || filterType === 'week') {
                const startOfWeek = new Date(today);
                startOfWeek.setDate(today.getDate() - today.getDay());
                return txDate >= startOfWeek;
            } else if (filterType === 'this-month' || filterType === 'month') {
                return txDate.getMonth() === now.getMonth() && txDate.getFullYear() === now.getFullYear();
            }
            return true; // all-time
        });
    },

    renderDashboard() {
        const filter = document.getElementById('dashboard-filter').value;
        const txs = this.getFilteredTransactions(filter);
        const profile = Store.getProfile();

        // Calculations
        const totalIncome = (profile.salary || 0) + (profile.extra || 0) - (profile.deductions || 0);
        const totalExpenses = txs.reduce((sum, tx) => sum + tx.amount, 0);
        
        // Balance depends on filter logic. If all time, balance is arbitrary without history of income.
        // Let's assume Profile Income is monthly. So balance makes sense mostly for 'this-month'.
        // We'll calculate balance = totalIncome - totalExpenses for the period (assuming income is fixed per month for simplicity)
        const balance = totalIncome - totalExpenses;

        document.getElementById('kpi-income').textContent = this.formatCurrency(totalIncome);
        document.getElementById('kpi-expenses').textContent = this.formatCurrency(totalExpenses);
        
        const balanceEl = document.getElementById('kpi-balance');
        balanceEl.textContent = this.formatCurrency(balance);
        balanceEl.style.color = balance < 0 ? 'var(--danger)' : 'var(--text-main)';

        // Avg daily
        const daysInPeriod = filter === 'this-month' ? new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate() : (filter === 'this-week' ? 7 : 30); // simplistic
        document.getElementById('kpi-avg-daily').textContent = `Avg: ${this.formatCurrency(totalExpenses / daysInPeriod)}/day`;

        // Budget Goal Status
        const budgetStatusEl = document.getElementById('kpi-budget-status');
        if (profile.budget > 0) {
            const percent = (totalExpenses / profile.budget) * 100;
            budgetStatusEl.textContent = `${percent.toFixed(1)}% of Budget used`;
            budgetStatusEl.className = `trend ${percent > 100 ? 'negative' : 'positive'}`;
        }

        this.render3DChart(txs);
        this.renderCategoryChart(txs);
        this.renderRecentTransactions(txs);
    },

    render3DChart(txs) {
        const container = document.getElementById('weekly-3d-chart-container');
        container.innerHTML = '';
        
        // Group by day of week (0-6, Sun-Sat)
        const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const data = [0, 0, 0, 0, 0, 0, 0];
        
        // Filter transactions for the last 7 days for this chart
        const now = new Date();
        const startOfWeek = new Date(now);
        startOfWeek.setDate(now.getDate() - now.getDay());

        const weeklyTxs = Store.getTransactions().filter(tx => {
            const d = new Date(tx.date);
            return d >= startOfWeek;
        });

        weeklyTxs.forEach(tx => {
            const dayIdx = new Date(tx.date).getDay();
            data[dayIdx] += tx.amount;
        });

        const max = Math.max(...data, 1); // Avoid div by 0

        days.forEach((day, i) => {
            const val = data[i];
            const height = (val / max) * 100; // % height
            
            const bar = document.createElement('div');
            bar.className = 'bar-container';
            bar.innerHTML = `
                <div class="tooltip">${day}: ${this.formatCurrency(val)}</div>
                <div class="bar-3d" style="height: ${height > 0 ? height : 2}%;"></div>
                <div class="bar-label">${day}</div>
            `;
            container.appendChild(bar);
        });
    },

    renderCategoryChart(txs) {
        const categoryTotals = {};
        txs.forEach(tx => {
            categoryTotals[tx.category] = (categoryTotals[tx.category] || 0) + tx.amount;
        });

        const data = Object.keys(categoryTotals).map(k => ({ value: categoryTotals[k], name: k }));
        
        const dom = document.getElementById('category-chart');
        if (!this.state.echartInstance) {
            this.state.echartInstance = echarts.init(dom);
        }

        const option = {
            tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
            legend: { top: 'bottom', textStyle: { color: '#94a3b8' } },
            series: [{
                name: 'Categories',
                type: 'pie',
                radius: ['40%', '70%'],
                avoidLabelOverlap: false,
                itemStyle: {
                    borderRadius: 10,
                    borderColor: '#0f172a',
                    borderWidth: 2
                },
                label: { show: false },
                data: data.length > 0 ? data : [{ value: 0, name: 'No Data' }]
            }]
        };

        this.state.echartInstance.setOption(option);
        
        // Responsive chart
        window.addEventListener('resize', () => {
            if(this.state.echartInstance) this.state.echartInstance.resize();
        });
    },

    renderRecentTransactions(txs) {
        const list = document.getElementById('dashboard-tx-list');
        list.innerHTML = '';
        const recent = txs.slice(0, 5);
        
        if (recent.length === 0) {
            list.innerHTML = '<p style="color:var(--text-muted); text-align:center;">No recent transactions.</p>';
            return;
        }

        recent.forEach(tx => {
            const el = document.createElement('div');
            el.style.display = 'flex';
            el.style.justifyContent = 'space-between';
            el.style.alignItems = 'center';
            el.style.padding = '12px 0';
            el.style.borderBottom = '1px solid var(--glass-border)';
            
            el.innerHTML = `
                <div style="display:flex; align-items:center; gap:15px;">
                    <span class="badge badge-${tx.category}">${tx.category}</span>
                    <div>
                        <div style="font-weight:500;">${tx.notes}</div>
                        <div style="font-size:0.8rem; color:var(--text-muted);">${tx.date}</div>
                    </div>
                </div>
                <div class="tx-amount">-${this.formatCurrency(tx.amount)}</div>
            `;
            list.appendChild(el);
        });
    },

    renderTransactions() {
        const sQuery = document.getElementById('tx-search').value.toLowerCase();
        const cFilter = document.getElementById('tx-category-filter').value;
        const tFilter = document.getElementById('tx-time-filter').value;

        let txs = Store.getTransactions();
        txs = this.getFilteredTransactions(tFilter, txs);
        
        if (cFilter !== 'all') {
            txs = txs.filter(t => t.category === cFilter);
        }
        if (sQuery) {
            txs = txs.filter(t => t.notes.toLowerCase().includes(sQuery));
        }

        const tbody = document.getElementById('tx-table-body');
        tbody.innerHTML = '';
        
        if (txs.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">No transactions found.</td></tr>';
            return;
        }

        txs.forEach(tx => {
            const tr = document.createElement('tr');
            const hasImg = !!tx.receipt;
            tr.innerHTML = `
                <td>${tx.date}</td>
                <td><span class="badge badge-${tx.category}">${tx.category}</span></td>
                <td>${tx.notes}</td>
                <td>
                    ${hasImg ? `<button class="btn-icon" onclick="App.viewImage('${tx.id}')"><i class="fa-solid fa-image" style="color:var(--primary);"></i></button>` : '<span style="color:var(--text-muted)">-</span>'}
                </td>
                <td class="tx-amount">-${this.formatCurrency(tx.amount)}</td>
                <td>
                    <button class="btn-icon" onclick="App.editTx('${tx.id}')"><i class="fa-solid fa-pen"></i></button>
                    <button class="btn-icon" onclick="App.deleteTx('${tx.id}')"><i class="fa-solid fa-trash"></i></button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    },

    renderGallery() {
        const grid = document.getElementById('receipts-gallery');
        grid.innerHTML = '';
        
        const txs = Store.getTransactions().filter(t => t.receipt);
        
        if (txs.length === 0) {
            grid.innerHTML = '<p style="color:var(--text-muted); grid-column: 1/-1; text-align:center; padding: 40px;">No receipts uploaded yet.</p>';
            return;
        }

        txs.forEach(tx => {
            const item = document.createElement('div');
            item.className = 'gallery-item';
            item.onclick = () => this.viewImage(tx.id);
            item.innerHTML = `
                <img src="${tx.receipt}" alt="Receipt">
                <div class="gallery-overlay">
                    <div style="font-weight:bold;">${this.formatCurrency(tx.amount)}</div>
                    <div>${tx.date} - ${tx.notes}</div>
                </div>
            `;
            grid.appendChild(item);
        });
    },

    deleteTx(id) {
        if(confirm('Are you sure you want to delete this transaction?')) {
            Store.deleteTransaction(id);
            this.showToast('Transaction deleted');
            this.renderTransactions();
            // Re-render dashboard if it might be affected
            if (document.getElementById('dashboard-view').classList.contains('active')) {
                this.renderDashboard();
            }
        }
    },

    editTx(id) {
        const tx = Store.getTransactions().find(t => t.id === id);
        if (tx) {
            document.getElementById('exp-amount').value = tx.amount;
            document.getElementById('exp-date').value = tx.date;
            document.getElementById('exp-category').value = tx.category;
            document.getElementById('exp-notes').value = tx.notes;
            
            if (tx.receipt) {
                this.state.currentTempImage = tx.receipt;
                this.updateReceiptPreview(tx.receipt);
                document.getElementById('enhancement-tools').style.display = 'block';
            } else {
                this.clearReceiptPreview();
            }
            
            this.state.editTxId = id;
            document.querySelector('[data-target="add-expense"]').click();
            document.querySelector('#add-expense-view h1').textContent = 'Edit Expense';
            document.querySelector('#add-expense-view .subtitle').textContent = 'Update transaction details';
        }
    },

    viewImage(txId) {
        const tx = Store.getTransactions().find(t => t.id === txId);
        if (tx && tx.receipt) {
            const modal = document.getElementById('image-modal');
            const modalImg = document.getElementById('modal-img');
            const caption = document.getElementById('modal-caption');
            
            modal.style.display = "block";
            modalImg.src = tx.receipt;
            caption.innerHTML = `${tx.date} - ${tx.notes} (${this.formatCurrency(tx.amount)})`;
        }
    }
};

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    App.init();
});

// Expose App to window for inline onclick handlers
window.App = App;
