// Глобальні змінні для IndexedDB
let db;
const DB_NAME = 'MathLibraryDB';
const STORE_NAME = 'materials';
const FILES_STORE_NAME = 'files';

// Змінні для управління файлами
let selectedFiles = [];
let currentObjectURL = null;

// Змінні для PDF.js
let pdfDoc = null;
let currentPageNum = 1;
let scale = 1.0; // Змінено з 1.5 на 1.0 (100% замість 150%)

// Змінні для контролю розміру шрифту в документах
let currentFontSize = 100;

// Змінні для GitHub Gist
const GIST_TOKEN_KEY = 'math_library_github_token';
const GIST_ID_KEY = 'math_library_gist_id';

// Збережемо оригінальний заголовок сторінки
const originalTitle = document.title;

// Максимальний розмір для вбудованих файлів (5MB)
const MAX_INLINE_SIZE = 5 * 1024 * 1024;

// Функції для зміни фавікона
let originalFavicon = '';

function getCurrentFavicon() {
    const favicon = document.querySelector('link[rel*="icon"]');
    return favicon ? favicon.href : '';
}

function changeFavicon(emoji) {
    // Видаляємо старі фавікони
    document.querySelectorAll('link[rel*="icon"]').forEach(link => link.remove());
    
    // Створюємо новий фавікон з emoji
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    
    // Фон
    ctx.fillStyle = '#4361ee';
    ctx.fillRect(0, 0, 32, 32);
    
    // Текст (emoji)
    ctx.font = '20px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'white';
    ctx.fillText(emoji, 16, 16);
    
    // Створюємо посилання на фавікон
    const favicon = document.createElement('link');
    favicon.rel = 'icon';
    favicon.href = canvas.toDataURL('image/png');
    document.head.appendChild(favicon);
}

function restoreFavicon() {
    document.querySelectorAll('link[rel*="icon"]').forEach(link => link.remove());
    
    if (originalFavicon) {
        const favicon = document.createElement('link');
        favicon.rel = 'icon';
        favicon.href = originalFavicon;
        document.head.appendChild(favicon);
    }
}

function getFileEmoji(fileType, fileName = '') {
    if (fileType === 'application/pdf') return '📕';
    if (fileType.includes('word') || fileType.includes('document') || 
        fileName.toLowerCase().endsWith('.docx') || fileName.toLowerCase().endsWith('.doc')) {
        return '📝';
    }
    if (fileType.includes('sheet')) return '📊';
    if (fileType.includes('presentation')) return '📑';
    if (fileType.startsWith('image/')) return '🖼️';
    if (fileType.startsWith('text/') || fileName.toLowerCase().endsWith('.txt')) return '📄';
    return '📎';
}

// Ключ для зберігання стану перегляду в localStorage
const PREVIEW_STATE_KEY = 'math_library_preview_state';

function checkAndRestorePreviewState() {
    return new Promise((resolve, reject) => {
        try {
            const savedState = localStorage.getItem(PREVIEW_STATE_KEY);
            if (savedState) {
                const state = JSON.parse(savedState);
                console.log('Перевірка стану перегляду...');
            }
            resolve();
        } catch (error) {
            console.error('Помилка перевірки стану перегляду:', error);
            resolve();
        }
    });
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Байт';
    const k = 1024;
    const sizes = ['Байт', 'КБ', 'МБ', 'ГБ'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function parseFileSize(sizeString) {
    if (!sizeString) return 0;
    
    const units = {
        'Байт': 1,
        'КБ': 1024,
        'МБ': 1024 * 1024,
        'ГБ': 1024 * 1024 * 1024
    };
    
    const match = sizeString.match(/([\d.]+)\s*(\S+)/);
    if (match) {
        const value = parseFloat(match[1]);
        const unit = match[2];
        return value * (units[unit] || 1);
    }
    return 0;
}

function isLargeFile(file) {
    return file.size > MAX_INLINE_SIZE;
}

// ========== УПРАВЛІННЯ ВКЛАДКАМИ ==========

function initTabs() {
    const navButtons = document.querySelectorAll('.nav-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    
    console.log('Знайдено кнопок:', navButtons.length);
    console.log('Знайдено вкладок:', tabContents.length);
    
    // Додаємо обробники подій для кожної кнопки
    navButtons.forEach(button => {
        button.addEventListener('click', function(e) {
            e.preventDefault();
            const targetTab = this.getAttribute('data-tab');
            console.log('Клік по кнопці:', targetTab);
            
            if (targetTab) {
                switchTab(targetTab);
            }
        });
    });
    
    // Активуємо першу вкладку за замовчуванням
    if (navButtons.length > 0) {
        const firstTab = document.querySelector('.nav-btn.active');
        if (!firstTab) {
            navButtons[0].classList.add('active');
            const defaultTab = navButtons[0].getAttribute('data-tab');
            if (defaultTab) {
                switchTab(defaultTab);
            }
        }
    }
}

function switchTab(tabId) {
    console.log('Перемикаємо на вкладку:', tabId);
    
    const navButtons = document.querySelectorAll('.nav-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    
    // Видаляємо активний клас з усіх кнопок
    navButtons.forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Видаляємо активний клас з усіх вкладок
    tabContents.forEach(tab => {
        tab.classList.remove('active');
    });
    
    // Додаємо активний клас до обраної кнопки
    const activeButton = document.querySelector(`.nav-btn[data-tab="${tabId}"]`);
    if (activeButton) {
        activeButton.classList.add('active');
    }
    
    // Додаємо активний клас до обраної вкладки
    const activeTab = document.getElementById(tabId);
    if (activeTab) {
        activeTab.classList.add('active');
        console.log('Вкладка активована:', tabId);
    } else {
        console.error('Вкладка не знайдена:', tabId);
    }
}

document.addEventListener('DOMContentLoaded', function() {
    // Збережемо оригінальний фавікон
    originalFavicon = getCurrentFavicon();
    
    // Ініціалізація вкладок
    initTabs();
    
    // Ініціалізація IndexedDB
    initIndexedDB().then(() => {
        console.log('IndexedDB ініціалізовано');
        return checkAndRestorePreviewState();
    }).then(() => {
        displayMaterials();
        displayStorageInfo();
    }).catch(error => {
        console.error('Помилка ініціалізації IndexedDB:', error);
    });
    
    // Перемикання між типами завантаження
    const fileTypeBtn = document.getElementById('file-type-btn');
    const linkTypeBtn = document.getElementById('link-type-btn');
    const fileUploadGroup = document.getElementById('file-upload-group');
    const linkUploadGroup = document.getElementById('link-upload-group');
    
    fileTypeBtn.addEventListener('click', function() {
        setActiveUploadType('file');
    });
    
    linkTypeBtn.addEventListener('click', function() {
        setActiveUploadType('link');
    });
    
    function setActiveUploadType(type) {
        fileTypeBtn.classList.remove('active');
        linkTypeBtn.classList.remove('active');
        
        fileUploadGroup.style.display = 'none';
        linkUploadGroup.style.display = 'none';
        
        if (type === 'file') {
            fileTypeBtn.classList.add('active');
            fileUploadGroup.style.display = 'block';
        } else if (type === 'link') {
            linkTypeBtn.classList.add('active');
            linkUploadGroup.style.display = 'block';
        }
    }
    
    // Обробка вибору файлів
    const fileUpload = document.getElementById('file-upload');
    const fileInfo = document.getElementById('file-info');
    const filesList = document.getElementById('files-list');
    const filesContainer = document.getElementById('files-container');
    const progressBar = document.getElementById('progress-bar');
    const progressFill = document.getElementById('progress-fill');
    const progressText = document.getElementById('progress-text');
    const uploadBtn = document.getElementById('upload-btn');
    const clearBtn = document.getElementById('clear-btn');
    const batchUploadForm = document.getElementById('batch-upload-form');
    
    fileUpload.addEventListener('change', function(e) {
        const newFiles = Array.from(e.target.files);
        
        newFiles.forEach(file => {
            if (!selectedFiles.some(f => f.name === file.name && f.size === file.size)) {
                selectedFiles.push(file);
            }
        });
        
        updateFilesList();
    });
    
    function updateFilesList() {
        if (selectedFiles.length > 0) {
            fileInfo.textContent = `Обрано ${selectedFiles.length} файлів`;
            filesList.style.display = 'block';
            
            filesContainer.innerHTML = '';
            
            selectedFiles.forEach((file, index) => {
                const fileItem = document.createElement('div');
                fileItem.className = 'file-item';
                
                fileItem.innerHTML = `
                    <div class="file-name">
                        ${file.name}
                    </div>
                    <div class="file-size">${formatFileSize(file.size)}</div>
                    <button class="remove-file" data-index="${index}">&times;</button>
                `;
                filesContainer.appendChild(fileItem);
            });
            
            document.querySelectorAll('.remove-file').forEach(btn => {
                btn.addEventListener('click', function() {
                    const index = parseInt(this.getAttribute('data-index'));
                    selectedFiles.splice(index, 1);
                    updateFilesList();
                });
            });
        } else {
            fileInfo.textContent = 'Файли не обрані';
            filesList.style.display = 'none';
        }
    }
    
    clearBtn.addEventListener('click', function() {
        selectedFiles = [];
        updateFilesList();
        fileUpload.value = '';
    });
    
    batchUploadForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        const category = document.getElementById('batch-category').value;
        
        if (!category) {
            alert('Будь ласка, оберіть категорію для файлів');
            return;
        }
        
        if (selectedFiles.length === 0) {
            alert('Будь ласка, оберіть файли для завантаження');
            return;
        }
        
        progressBar.style.display = 'block';
        progressFill.style.width = '0%';
        progressText.textContent = 'Підготовка до завантаження...';
        
        let uploadedCount = 0;
        let errors = [];
        
        for (let i = 0; i < selectedFiles.length; i++) {
            const file = selectedFiles[i];
            
            try {
                await processFileUpload(file, category);
                uploadedCount++;
                
                const progress = (uploadedCount / selectedFiles.length) * 100;
                progressFill.style.width = `${progress}%`;
                progressText.textContent = `Завантажено ${uploadedCount} з ${selectedFiles.length} файлів`;
            } catch (error) {
                console.error(`Помилка при завантаженні файлу ${file.name}:`, error);
                errors.push(file.name);
            }
        }
        
        setTimeout(() => {
            let message = `Успішно завантажено ${uploadedCount} з ${selectedFiles.length} файлів у категорію "${getCategoryName(category)}"`;
            
            if (errors.length > 0) {
                message += `\n\nПомилки при завантаженні: ${errors.join(', ')}`;
            }
            
            alert(message);
            
            selectedFiles = [];
            updateFilesList();
            fileUpload.value = '';
            progressBar.style.display = 'none';
            progressText.textContent = '';
            
            displayMaterials();
            displayStorageInfo();
            
            // Перемикаємо на відповідну вкладку
            switchTab(category);
        }, 500);
    });
    
    // Обробка форми для додавання посилань
    const linkMaterialForm = document.getElementById('link-material-form');
    linkMaterialForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        const title = document.getElementById('link-title').value;
        const description = document.getElementById('link-description').value;
        const link = document.getElementById('link-url').value;
        const category = document.getElementById('link-category').value;
        
        if (!title || !link) {
            alert('Будь ласка, заповніть обов\'язкові поля');
            return;
        }
        
        const newMaterial = {
            title,
            category: category,
            description,
            type: 'link',
            link: link,
            createdAt: new Date().toISOString()
        };
        
        try {
            await saveMaterial(newMaterial);
            
            linkMaterialForm.reset();
            
            alert(`Посилання успішно додано до категорії "${getCategoryName(category)}"!`);
            
            displayMaterials();
            
            // Перемикаємо на відповідну вкладку
            switchTab(category);
        } catch (error) {
            console.error('Помилка при додаванні посилання:', error);
            alert('Помилка при додаванні посилання');
        }
    });
    
    // Експорт даних
    document.getElementById('export-btn').addEventListener('click', exportData);
    
    // Імпорт даних
    document.getElementById('import-btn').addEventListener('click', function() {
        document.getElementById('import-file').click();
    });
    
    document.getElementById('import-file').addEventListener('change', importData);
    
    // GitHub Gist функціонал
    document.getElementById('save-to-gist').addEventListener('click', saveToGist);
    document.getElementById('load-from-gist').addEventListener('click', loadFromGist);
    document.getElementById('clear-gist-token').addEventListener('click', clearGistToken);
    document.getElementById('github-token').addEventListener('change', saveToken);
    
    // Ручний експорт/імпорт JSON
    document.getElementById('export-json').addEventListener('click', exportToJSON);
    document.getElementById('import-json').addEventListener('click', function() {
        document.getElementById('json-file-input').click();
    });
    document.getElementById('json-file-input').addEventListener('change', importFromJSON);
    
    // Завантаження збереженого токена
    loadSavedToken();
    
    function getCategoryName(category) {
        const categories = {
            'textbooks': 'Підручники',
            'algebra': 'Алгебра',
            'geometry': 'Геометрія',
            'useful': 'Корисне'
        };
        return categories[category] || category;
    }
});

// ========== INDEXEDDB ФУНКЦІЇ ==========

function initIndexedDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 3);
        
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            db = request.result;
            resolve();
        };
        
        request.onupgradeneeded = (event) => {
            const database = event.target.result;
            
            // Основне сховище для матеріалів
            if (!database.objectStoreNames.contains(STORE_NAME)) {
                const store = database.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
                store.createIndex('category', 'category', { unique: false });
            }
            
            // Сховище для великих файлів
            if (!database.objectStoreNames.contains(FILES_STORE_NAME)) {
                const fileStore = database.createObjectStore(FILES_STORE_NAME, { keyPath: 'id' });
                fileStore.createIndex('name', 'name', { unique: false });
            }
        };
        
        request.onblocked = () => {
            console.warn('База даних заблокована для оновлення');
        };
    });
}

function saveMaterial(material) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.add(material);
        
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function getAllMaterials() {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.getAll();
        
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function deleteMaterial(id) {
    return new Promise(async (resolve, reject) => {
        try {
            const material = await getMaterialById(id);
            
            const transaction = db.transaction([STORE_NAME], 'readwrite');
            const store = transaction.objectStore(STORE_NAME);
            const request = store.delete(id);
            
            request.onsuccess = async () => {
                if (material && material.type === 'file' && material.fileInfo && material.fileInfo.isLargeFile) {
                    try {
                        await deleteLargeFile(material.fileInfo.fileId);
                    } catch (error) {
                        console.error('Помилка видалення великого файлу:', error);
                    }
                }
                resolve();
            };
            
            request.onerror = () => reject(request.error);
        } catch (error) {
            reject(error);
        }
    });
}

function deleteLargeFile(fileId) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([FILES_STORE_NAME], 'readwrite');
        const fileStore = transaction.objectStore(FILES_STORE_NAME);
        const request = fileStore.delete(fileId);
        
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

function clearAllMaterials() {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.clear();
        
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

// ========== ФУНКЦІЇ ДЛЯ ВЕЛИКИХ ФАЙЛІВ ==========

async function saveLargeFile(file) {
    return new Promise((resolve, reject) => {
        const fileId = 'file_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        
        const transaction = db.transaction([FILES_STORE_NAME], 'readwrite');
        const fileStore = transaction.objectStore(FILES_STORE_NAME);
        
        const fileRecord = {
            id: fileId,
            file: file,
            name: file.name,
            size: file.size,
            type: file.type,
            uploadedAt: new Date().toISOString()
        };
        
        const request = fileStore.add(fileRecord);
        
        request.onsuccess = () => {
            resolve({
                fileId: fileId,
                fileName: file.name,
                fileSize: formatFileSize(file.size),
                fileType: file.type,
                isLargeFile: true
            });
        };
        
        request.onerror = () => reject(request.error);
    });
}

async function getLargeFile(fileId) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([FILES_STORE_NAME], 'readonly');
        const fileStore = transaction.objectStore(FILES_STORE_NAME);
        const request = fileStore.get(fileId);
        
        request.onsuccess = () => {
            if (request.result) {
                resolve(request.result.file);
            } else {
                reject(new Error('Файл не знайдено'));
            }
        };
        
        request.onerror = () => reject(request.error);
    });
}

function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = e => resolve(e.target.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

async function processFileUpload(file, category) {
    return new Promise(async (resolve, reject) => {
        const fileNameWithoutExt = file.name.replace(/\.[^/.]+$/, "");
        
        try {
            let fileData;
            let fileInfo = {};
            
            if (isLargeFile(file)) {
                // Великий файл - зберігаємо окремо
                fileInfo = await saveLargeFile(file);
                fileData = null;
            } else {
                // Маленький файл - зберігаємо як DataURL
                fileData = await readFileAsDataURL(file);
                fileInfo = {
                    fileName: file.name,
                    fileSize: formatFileSize(file.size),
                    fileType: file.type,
                    isLargeFile: false
                };
            }
            
            const newMaterial = {
                title: fileNameWithoutExt,
                category,
                description: '',
                type: 'file',
                data: fileData,
                fileInfo: fileInfo,
                createdAt: new Date().toISOString()
            };
            
            await saveMaterial(newMaterial);
            resolve();
            
        } catch (error) {
            reject(error);
        }
    });
}

// ========== ВІДОБРАЖЕННЯ МАТЕРІАЛІВ ==========

function getFileIcon(fileType, fileName = '') {
    if (fileType === 'application/pdf') return '📕';
    if (fileType.includes('word') || fileType.includes('document') || 
        fileName.toLowerCase().endsWith('.docx') || fileName.toLowerCase().endsWith('.doc')) {
        return '📝';
    }
    if (fileType.includes('sheet')) return '📊';
    if (fileType.includes('presentation')) return '📑';
    if (fileType.startsWith('image/')) return '🖼️';
    if (fileType.startsWith('text/') || fileName.toLowerCase().endsWith('.txt')) return '📄';
    return '📎';
}

async function displayMaterials() {
    try {
        const allMaterials = await getAllMaterials();
        
        document.getElementById('textbooks-materials').innerHTML = '';
        document.getElementById('algebra-materials').innerHTML = '';
        document.getElementById('geometry-materials').innerHTML = '';
        document.getElementById('useful-materials').innerHTML = '';
        
        const materialsByCategory = {
            textbooks: allMaterials.filter(m => m.category === 'textbooks'),
            algebra: allMaterials.filter(m => m.category === 'algebra'),
            geometry: allMaterials.filter(m => m.category === 'geometry'),
            useful: allMaterials.filter(m => m.category === 'useful')
        };
        
        Object.keys(materialsByCategory).forEach(category => {
            const container = document.getElementById(`${category}-materials`);
            const materials = materialsByCategory[category];
            
            if (materials.length === 0) {
                container.innerHTML = '<div class="empty-message">Поки що немає матеріалів у цьому розділі</div>';
            } else {
                materials.forEach(material => {
                    const materialItem = document.createElement('div');
                    materialItem.className = 'material-item';
                    
                    let fileIcon = '🔗';
                    let metaInfo = '';
                    let actions = '';
                    
                    if (material.type === 'file') {
                        if (material.fileInfo) {
                            fileIcon = getFileIcon(material.fileInfo.fileType, material.fileInfo.fileName);
                            if (material.fileInfo.fileSize) {
                                metaInfo = `<div class="material-meta">${material.fileInfo.fileSize}</div>`;
                            }
                            
                            actions = `
                                <a href="#" class="material-link preview-btn" data-id="${material.id}">👁️ Перегляд</a>
                                <a href="#" class="material-link download-btn" data-id="${material.id}" data-filename="${material.fileInfo.fileName}">📥 Завантажити</a>
                                <a href="#" class="material-link delete-btn" data-id="${material.id}" style="color: var(--danger-color)">🗑️ Видалити</a>
                            `;
                        } else {
                            fileIcon = '📎';
                            actions = `
                                <a href="#" class="material-link preview-btn" data-id="${material.id}">👁️ Перегляд</a>
                                <a href="#" class="material-link download-btn" data-id="${material.id}" data-filename="${material.title || 'file'}">📥 Завантажити</a>
                                <a href="#" class="material-link delete-btn" data-id="${material.id}" style="color: var(--danger-color)">🗑️ Видалити</a>
                            `;
                        }
                    } else {
                        actions = `
                            <a href="${material.link}" target="_blank" class="material-link">🔗 Перейти</a>
                            <a href="#" class="material-link delete-btn" data-id="${material.id}" style="color: var(--danger-color)">🗑️ Видалити</a>
                        `;
                    }
                    
                    materialItem.innerHTML = `
                        <div class="material-icon">${fileIcon}</div>
                        <div class="material-content">
                            <div class="material-title">
                                ${material.type === 'file' ? (material.fileInfo?.fileName || material.title) : material.title}
                            </div>
                            ${material.description ? `<div class="material-description">${material.description}</div>` : ''}
                            ${metaInfo}
                        </div>
                        <div class="material-actions">
                            ${actions}
                        </div>
                    `;
                    
                    container.appendChild(materialItem);
                });
            }
        });
        
        addEventHandlers();
        
    } catch (error) {
        console.error('Помилка при відображенні матеріалів:', error);
    }
}

function addEventHandlers() {
    document.querySelectorAll('.preview-btn, .download-btn, .delete-btn').forEach(btn => {
        btn.replaceWith(btn.cloneNode(true));
    });
    
    document.querySelectorAll('.preview-btn').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.preventDefault();
            const materialId = parseInt(this.getAttribute('data-id'));
            openPreview(materialId);
        });
    });
    
    document.querySelectorAll('.download-btn').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.preventDefault();
            const materialId = parseInt(this.getAttribute('data-id'));
            const fileName = this.getAttribute('data-filename');
            downloadMaterial(materialId, fileName);
        });
    });
    
    document.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.preventDefault();
            const materialId = parseInt(this.getAttribute('data-id'));
            if (confirm('Ви впевнені, що хочете видалити цей матеріал?')) {
                deleteMaterial(materialId).then(() => {
                    displayMaterials();
                    displayStorageInfo();
                }).catch(error => {
                    console.error('Помилка видалення матеріалу:', error);
                    alert('Помилка видалення матеріалу');
                });
            }
        });
    });
}

// ========== ЗАВАНТАЖЕННЯ ФАЙЛІВ ==========

async function downloadMaterial(materialId, fileName) {
    try {
        const material = await getMaterialById(materialId);
        if (!material || material.type !== 'file') return;
        
        let fileBlob;
        
        if (material.fileInfo && material.fileInfo.isLargeFile) {
            const file = await getLargeFile(material.fileInfo.fileId);
            fileBlob = file;
        } else if (material.data) {
            fileBlob = dataURLToBlob(material.data);
        } else {
            throw new Error('Немає даних для завантаження');
        }
        
        const url = URL.createObjectURL(fileBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName || (material.fileInfo?.fileName || 'file');
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
    } catch (error) {
        console.error('Помилка при завантаженні файлу:', error);
        alert('Помилка завантаження файлу: ' + error.message);
    }
}

function getMaterialById(id) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.get(id);
        
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function dataURLToBlob(dataURL) {
    if (!dataURL) throw new Error('Немає даних для конвертації');
    
    const parts = dataURL.split(',');
    const mime = parts[0].match(/:(.*?);/)[1];
    const byteString = atob(parts[1]);
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
    }
    return new Blob([ab], { type: mime });
}

// ========== ОНОВЛЕНІ ФУНКЦІЇ ДЛЯ ПЕРЕГЛЯДУ ФАЙЛІВ ==========

async function openPreview(materialId) {
    try {
        const material = await getMaterialById(materialId);
        if (!material || material.type !== 'file') {
            alert('Файл не знайдено');
            return;
        }
        
        const previewModal = document.getElementById('preview-modal');
        const previewTitle = document.getElementById('preview-title');
        const previewContainer = document.getElementById('preview-container');
        
        const fileName = material.fileInfo?.fileName || material.title || 'Файл';
        const fileType = material.fileInfo?.fileType || 'application/octet-stream';
        
        document.title = `${fileName} - ${originalTitle}`;
        changeFavicon(getFileEmoji(fileType, fileName));
        
        // Створюємо компактне меню керування в заголовку
        createCompactControls(fileType, material, fileName);
        
        previewTitle.textContent = fileName;
        previewContainer.innerHTML = '<div style="display: flex; justify-content: center; align-items: center; height: 100%;">Завантаження...</div>';
        
        previewModal.style.display = 'flex';
        
        let fileBlob;
        
        try {
            // Отримуємо файл для перегляду
            if (material.fileInfo && material.fileInfo.isLargeFile) {
                fileBlob = await getLargeFile(material.fileInfo.fileId);
            } else if (material.data) {
                fileBlob = dataURLToBlob(material.data);
            } else {
                throw new Error('Немає даних для перегляду');
            }
            
            // Відображаємо файл залежно від типу
            await displayFileContent(fileBlob, fileType, fileName, material, previewContainer);
            
        } catch (error) {
            console.error('Помилка при відкритті перегляду:', error);
            previewContainer.innerHTML = `
                <div class="unsupported-preview">
                    <p>Помилка при відкритті файлу: ${error.message}</p>
                    <p>Будь ласка, завантажте файл для перегляду.</p>
                    <button class="material-link" onclick="downloadMaterial(${material.id}, '${material.fileInfo?.fileName || 'file'}')">Завантажити файл</button>
                </div>
            `;
        }
        
    } catch (error) {
        console.error('Помилка при відкритті перегляду:', error);
        alert('Помилка відкриття файлу для перегляду: ' + error.message);
    }
}

function createCompactControls(fileType, material, fileName) {
    const previewHeader = document.querySelector('.preview-header');
    
    // Створюємо контейнер для заголовка та керування
    const titleContainer = document.createElement('div');
    titleContainer.className = 'preview-title-container';
    
    // Додаємо заголовок
    const title = document.getElementById('preview-title');
    titleContainer.appendChild(title);
    
    // Створюємо компактне меню керування
    const controlsContainer = document.createElement('div');
    controlsContainer.className = 'preview-controls-compact';
    controlsContainer.id = 'preview-controls-compact';
    
    // Очищаємо старий заголовок і додаємо нову структуру
    previewHeader.innerHTML = '';
    previewHeader.appendChild(titleContainer);
    previewHeader.appendChild(controlsContainer);
    
    // Додаємо кнопку закриття
    const closeBtn = document.createElement('button');
    closeBtn.className = 'close-preview';
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', closePreviewModal);
    previewHeader.appendChild(closeBtn);
    
    // Очищаємо контейнер керування
    controlsContainer.innerHTML = '';
    
    if (fileType === 'application/pdf') {
        createPDFCompactControls(controlsContainer);
    } else if (fileType.includes('word') || fileType.includes('document') || 
               fileName.toLowerCase().endsWith('.docx') || fileName.toLowerCase().endsWith('.doc') ||
               fileType.includes('text/') || fileType === 'application/json' || 
               fileName.toLowerCase().endsWith('.txt')) {
        createTextCompactControls(controlsContainer);
    }
}

function createPDFCompactControls(controlsContainer) {
    controlsContainer.innerHTML = `
        <div class="preview-nav-controls-compact">
            <button class="preview-control-btn-compact prev-btn-compact" title="Попередня сторінка">‹</button>
            <form class="page-input-form-compact">
                <input type="number" class="preview-page-input-compact" id="preview-page-input-compact" 
                       value="1" min="1" max="1" aria-label="Номер сторінки">
                <span class="page-separator-compact">/</span>
                <span id="preview-total-pages-compact" class="total-pages-compact">1</span>
            </form>
            <button class="preview-control-btn-compact next-btn-compact" title="Наступна сторінка">›</button>
        </div>
        <div class="preview-zoom-controls-compact">
            <button class="preview-control-btn-compact zoom-out-compact" title="Зменшити">−</button>
            <span class="preview-control-info-compact" id="preview-zoom-level-compact">100%</span>
            <button class="preview-control-btn-compact zoom-in-compact" title="Збільшити">+</button>
        </div>
    `;
    
    // Додаємо обробники подій
    controlsContainer.querySelector('.prev-btn-compact').addEventListener('click', onPrevPageBook);
    controlsContainer.querySelector('.next-btn-compact').addEventListener('click', onNextPageBook);
    controlsContainer.querySelector('.zoom-out-compact').addEventListener('click', zoomOutBook);
    controlsContainer.querySelector('.zoom-in-compact').addEventListener('click', zoomInBook);
    
    const pageInput = controlsContainer.querySelector('.preview-page-input-compact');
    const pageForm = controlsContainer.querySelector('.page-input-form-compact');
    
    pageForm.addEventListener('submit', function(e) {
        e.preventDefault();
        const pageNum = parseInt(pageInput.value);
        if (pageNum >= 1 && pageNum <= pdfDoc?.numPages) {
            gotoPageBook(pageNum);
        }
    });
    
    pageInput.addEventListener('change', function() {
        const pageNum = parseInt(this.value);
        if (pageNum >= 1 && pageNum <= pdfDoc?.numPages) {
            gotoPageBook(pageNum);
        } else {
            this.value = currentPageNum;
        }
    });
    
    const totalPagesElement = controlsContainer.querySelector('#preview-total-pages-compact');
    totalPagesElement.addEventListener('click', function() {
        pageInput.focus();
        pageInput.select();
    });
}

function createTextCompactControls(controlsContainer) {
    controlsContainer.innerHTML = `
        <div class="preview-font-controls-compact">
            <button class="preview-control-btn-compact font-decrease-compact" title="Зменшити шрифт">−</button>
            <span class="preview-control-info-compact" id="preview-font-size-compact">100%</span>
            <button class="preview-control-btn-compact font-increase-compact" title="Збільшити шрифт">+</button>
        </div>
    `;
    
    // Додаємо обробники подій
    controlsContainer.querySelector('.font-decrease-compact').addEventListener('click', function() {
        if (currentFontSize > 50) {
            currentFontSize -= 10;
            updateTextFontSizeCompact();
        }
    });
    
    controlsContainer.querySelector('.font-increase-compact').addEventListener('click', function() {
        if (currentFontSize < 200) {
            currentFontSize += 10;
            updateTextFontSizeCompact();
        }
    });
}

function updateTextFontSizeCompact() {
    const fontSizeElement = document.getElementById('preview-font-size-compact');
    if (fontSizeElement) {
        fontSizeElement.textContent = `${currentFontSize}%`;
    }
    
    // Оновлюємо розмір шрифту для текстового вмісту
    const textPreview = document.querySelector('.text-preview');
    const docPreview = document.querySelector('.doc-preview');
    
    if (textPreview) {
        textPreview.style.fontSize = `${currentFontSize}%`;
    }
    if (docPreview) {
        docPreview.style.fontSize = `${currentFontSize}%`;
    }
}

async function displayFileContent(fileBlob, fileType, fileName, material, previewContainer) {
    if (fileType.startsWith('image/')) {
        const img = document.createElement('img');
        img.src = URL.createObjectURL(fileBlob);
        img.alt = material.title;
        img.className = 'image-preview';
        previewContainer.innerHTML = '';
        previewContainer.appendChild(img);
    } else if (fileType === 'application/pdf') {
        await displayBookViewPDF(fileBlob, previewContainer, material, fileName);
    } else if (fileType.includes('text/') || fileType === 'application/json' || fileName.toLowerCase().endsWith('.txt')) {
        await displayTextFile(fileBlob, previewContainer);
    } else if (fileType.includes('word') || fileType.includes('document') || 
              fileName.toLowerCase().endsWith('.docx') || fileName.toLowerCase().endsWith('.doc')) {
        await displayDocx(fileBlob, previewContainer, material, fileName);
    } else {
        previewContainer.innerHTML = `
            <div class="unsupported-preview">
                <p>Перегляд цього типу файлів не підтримується.</p>
                <p>Будь ласка, завантажте файл для перегляду.</p>
                <button class="material-link" onclick="downloadMaterial(${material.id}, '${fileName}')">Завантажити файл</button>
            </div>
        `;
    }
}

// Нова функція для перегляду PDF у стилі книжки (оновлена)
async function displayBookViewPDF(fileBlob, previewContainer, material, fileName) {
    previewContainer.innerHTML = '<div style="display: flex; justify-content: center; align-items: center; height: 100%;">Завантаження PDF...</div>';
    
    try {
        const arrayBuffer = await fileBlob.arrayBuffer();
        
        if (typeof pdfjsLib === 'undefined') {
            previewContainer.innerHTML = `
                <div class="unsupported-preview">
                    <p>Бібліотека PDF.js не завантажена. Будь ласка, перезавантажте сторінку.</p>
                    <button class="material-link" onclick="downloadMaterial(${material.id}, '${fileName}')">Завантажити файл</button>
                </div>
            `;
            return;
        }
        
        // Для PDF.js версії 3.x використовуємо вбудований worker
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        
        const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
        
        loadingTask.promise.then(function(pdf) {
            pdfDoc = pdf;
            currentPageNum = 1;
            
            // Створюємо інтерфейс книжки БЕЗ дублювання елементів керування
            const bookView = document.createElement('div');
            bookView.className = 'book-view';
            
            // Контейнер для сторінок
            const pagesContainer = document.createElement('div');
            pagesContainer.className = 'book-pages-container';
            
            // Контейнер для поточної сторінки
            const currentPageContainer = document.createElement('div');
            currentPageContainer.className = 'book-current-page';
            currentPageContainer.id = 'book-current-page-container';
            
            pagesContainer.appendChild(currentPageContainer);
            bookView.appendChild(pagesContainer);
            
            previewContainer.innerHTML = '';
            previewContainer.appendChild(bookView);
            
            // Відображаємо першу сторінку
            renderBookPage(currentPageNum, currentPageContainer, scale);
            
            // Оновлюємо інформацію про сторінку в компактному меню
            updateBookPageInfoCompact();
            updateBookZoomInfoCompact();
            
        }).catch(function(error) {
            console.error('Помилка завантаження PDF:', error);
            previewContainer.innerHTML = `
                <div class="unsupported-preview">
                    <p>Не вдалося завантажити PDF.</p>
                    <p>Помилка: ${error.message}</p>
                    <button class="material-link" onclick="downloadMaterial(${material.id}, '${fileName}')">Завантажити файл</button>
                </div>
            `;
        });
        
    } catch (error) {
        console.error('Помилка обробки PDF:', error);
        previewContainer.innerHTML = `
            <div class="unsupported-preview">
                <p>Помилка при перегляді PDF файлу: ${error.message}</p>
                <button class="material-link" onclick="downloadMaterial(${material.id}, '${fileName}')">Завантажити файл</button>
            </div>
        `;
    }
}

// Функції для книжного перегляду PDF
function renderBookPage(pageNum, container, currentScale) {
    pdfDoc.getPage(pageNum).then(function(page) {
        const viewport = page.getViewport({ scale: currentScale });
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        canvas.className = 'book-page-canvas';
        
        container.innerHTML = '';
        container.appendChild(canvas);
        
        const renderContext = {
            canvasContext: ctx,
            viewport: viewport
        };
        
        page.render(renderContext).promise.then(function() {
            console.log(`PDF сторінка ${pageNum} успішно відображена`);
        }).catch(function(error) {
            console.error(`Помилка рендерингу сторінки ${pageNum}:`, error);
            container.innerHTML = `
                <div class="unsupported-preview">
                    <p>Помилка відображення сторінки ${pageNum}</p>
                    <p>${error.message}</p>
                </div>
            `;
        });
    }).catch(function(error) {
        console.error(`Помилка завантаження сторінки ${pageNum}:`, error);
        container.innerHTML = `
            <div class="unsupported-preview">
                <p>Помилка завантаження сторінки ${pageNum}</p>
                <p>${error.message}</p>
            </div>
        `;
    });
}

function onPrevPageBook() {
    if (currentPageNum <= 1) return;
    currentPageNum--;
    renderBookPage(currentPageNum, document.getElementById('book-current-page-container'), scale);
    updateBookPageInfoCompact();
}

function onNextPageBook() {
    if (currentPageNum >= pdfDoc.numPages) return;
    currentPageNum++;
    renderBookPage(currentPageNum, document.getElementById('book-current-page-container'), scale);
    updateBookPageInfoCompact();
}

function gotoPageBook(pageNum) {
    if (pageNum >= 1 && pageNum <= pdfDoc.numPages) {
        currentPageNum = pageNum;
        renderBookPage(currentPageNum, document.getElementById('book-current-page-container'), scale);
        updateBookPageInfoCompact();
    }
}

function zoomOutBook() {
    if (scale > 0.5) {
        scale -= 0.1;
        renderBookPage(currentPageNum, document.getElementById('book-current-page-container'), scale);
        updateBookZoomInfoCompact();
    }
}

function zoomInBook() {
    if (scale < 3) {
        scale += 0.1;
        renderBookPage(currentPageNum, document.getElementById('book-current-page-container'), scale);
        updateBookZoomInfoCompact();
    }
}

// Оновлені функції для оновлення інформації в компактному меню
function updateBookPageInfoCompact() {
    const pageInput = document.getElementById('preview-page-input-compact');
    const totalPagesElement = document.getElementById('preview-total-pages-compact');
    
    if (pageInput && pdfDoc) {
        pageInput.value = currentPageNum;
        pageInput.max = pdfDoc.numPages;
    }
    if (totalPagesElement && pdfDoc) {
        totalPagesElement.textContent = pdfDoc.numPages;
    }
}

function updateBookZoomInfoCompact() {
    const zoomLevelElement = document.getElementById('preview-zoom-level-compact');
    if (zoomLevelElement) {
        zoomLevelElement.textContent = Math.round(scale * 100) + '%';
    }
}

// Оновлюємо функції для текстових файлів
async function displayTextFile(fileBlob, previewContainer) {
    const text = await fileBlob.text();
    const textPreview = document.createElement('div');
    textPreview.className = 'text-preview';
    
    textPreview.textContent = text;
    textPreview.style.fontSize = `${currentFontSize}%`;
    textPreview.style.whiteSpace = 'pre-wrap';
    textPreview.style.lineHeight = '1.6';
    textPreview.style.padding = '2rem';
    textPreview.style.overflow = 'auto';
    textPreview.style.height = '100%';
    
    previewContainer.innerHTML = '';
    previewContainer.appendChild(textPreview);
    
    // Оновлюємо відображення розміру шрифту в компактному меню
    updateTextFontSizeCompact();
}

async function displayDocx(fileBlob, previewContainer, material, fileName) {
    previewContainer.innerHTML = '<div style="display: flex; justify-content: center; align-items: center; height: 100%;">Завантаження документа...</div>';
    
    try {
        const arrayBuffer = await fileBlob.arrayBuffer();
        
        if (typeof mammoth === 'undefined') {
            previewContainer.innerHTML = `
                <div class="unsupported-preview">
                    <p>Бібліотека Mammoth не завантажена. Будь ласка, перезавантажте сторінку.</p>
                    <button class="material-link" onclick="downloadMaterial(${material.id}, '${fileName}')">Завантажити файл</button>
                </div>
            `;
            return;
        }
        
        mammoth.convertToHtml({arrayBuffer: arrayBuffer})
            .then(function(result) {
                const docxPreview = document.createElement('div');
                docxPreview.className = 'doc-preview';
                docxPreview.innerHTML = result.value;
                
                const style = document.createElement('style');
                style.textContent = `
                    .doc-preview {
                        padding: 2rem;
                        line-height: 1.6;
                        font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                        font-size: ${currentFontSize}%;
                        overflow: auto;
                        height: 100%;
                    }
                    .doc-preview h1, .doc-preview h2, .doc-preview h3 {
                        margin-top: 1.5rem;
                        margin-bottom: 1rem;
                    }
                    .doc-preview p {
                        margin-bottom: 1rem;
                    }
                    .doc-preview ul, .doc-preview ol {
                        margin-left: 2rem;
                        margin-bottom: 1rem;
                    }
                    .doc-preview table {
                        border-collapse: collapse;
                        width: 100%;
                        margin-bottom: 1rem;
                    }
                    .doc-preview table, .doc-preview th, .doc-preview td {
                        border: 1px solid #ddd;
                        padding: 0.5rem;
                    }
                `;
                docxPreview.appendChild(style);
                
                previewContainer.innerHTML = '';
                previewContainer.appendChild(docxPreview);
                
                // Оновлюємо відображення розміру шрифту в компактному меню
                updateTextFontSizeCompact();
            })
            .catch(function(error) {
                console.error('Помилка конвертації документа:', error);
                previewContainer.innerHTML = `
                    <div class="unsupported-preview">
                        <p>Помилка при перегляді документа.</p>
                        <p>Будь ласка, завантажте файл для перегляду.</p>
                        <button class="material-link" onclick="downloadMaterial(${material.id}, '${fileName}')">Завантажити файл</button>
                    </div>
                `;
            });
    } catch (error) {
        console.error('Помилка обробки документа:', error);
        previewContainer.innerHTML = `
            <div class="unsupported-preview">
                <p>Помилка при перегляді документа.</p>
                <p>Будь ласка, завантажте файл для перегляду.</p>
                <button class="material-link" onclick="downloadMaterial(${material.id}, '${fileName}')">Завантажити файл</button>
            </div>
        `;
    }
}

function closePreviewModal() {
    if (currentObjectURL) {
        URL.revokeObjectURL(currentObjectURL);
        currentObjectURL = null;
    }
    
    // Відновлюємо оригінальну структуру заголовка
    const previewHeader = document.querySelector('.preview-header');
    previewHeader.innerHTML = `
        <h3 class="preview-title" id="preview-title">Перегляд файлу</h3>
        <button class="close-preview" id="close-preview">&times;</button>
    `;
    
    // Додаємо обробник для кнопки закриття
    document.getElementById('close-preview').addEventListener('click', closePreviewModal);
    
    document.getElementById('preview-modal').style.display = 'none';
    
    document.title = originalTitle;
    restoreFavicon();
    
    // Скидаємо стан
    pdfDoc = null;
    currentPageNum = 1;
    scale = 1.0; // Змінено з 1.5 на 1.0 (100% замість 150%)
    currentFontSize = 100;
}

// Оновлюємо обробник закриття модального вікна
document.getElementById('close-preview').addEventListener('click', closePreviewModal);
document.getElementById('preview-modal').addEventListener('click', function(e) {
    if (e.target === this) closePreviewModal();
});

// ========== ЕКСПОРТ/ІМПОРТ ==========

async function exportData() {
    try {
        const materials = await getAllMaterials();
        
        const exportData = materials.map(material => {
            if (material.type === 'file') {
                return {
                    ...material,
                    data: null,
                    fileInfo: material.fileInfo ? {
                        ...material.fileInfo,
                        fileName: material.fileInfo.fileName || 'Невідомий файл',
                        fileSize: material.fileInfo.fileSize || '0 Байт',
                        fileType: material.fileInfo.fileType || 'application/octet-stream',
                        isLargeFile: material.fileInfo.isLargeFile || false
                    } : {
                        fileName: 'Невідомий файл',
                        fileSize: '0 Байт',
                        fileType: 'application/octet-stream',
                        isLargeFile: false
                    }
                };
            }
            return material;
        });

        const dataStr = JSON.stringify(exportData, null, 2);
        
        if (dataStr.length > 500000000) {
            throw new Error('Дані занадто великі для експорту');
        }

        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(dataBlob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = 'math_library_backup.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        
        URL.revokeObjectURL(url);
        
        alert(`Експорт завершено! Експортовано ${materials.length} матеріалів.`);
    } catch (error) {
        console.error('Помилка експорту:', error);
        alert('Помилка експорту даних: ' + error.message);
    }
}

async function importData(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    try {
        const text = await file.text();
        const importedData = JSON.parse(text);
        
        if (!Array.isArray(importedData)) {
            throw new Error('Невірний формат файлу');
        }
        
        if (confirm(`Ви впевнені, що хочете імпортувати ${importedData.length} матеріалів? Поточні дані будуть видалені.`)) {
            await clearAllMaterials();
            
            let importedCount = 0;
            let errors = [];
            
            for (const material of importedData) {
                try {
                    await saveMaterial(material);
                    importedCount++;
                } catch (error) {
                    console.error('Помилка імпорту матеріалу:', error);
                    errors.push(material.title || 'Невідомий матеріал');
                }
            }
            
            let message = `Успішно імпортовано ${importedCount} з ${importedData.length} матеріалів.`;
            
            if (errors.length > 0) {
                message += `\n\nПомилки при імпорті: ${errors.join(', ')}`;
            }
            
            alert(message);
            
            displayMaterials();
            displayStorageInfo();
            
            event.target.value = '';
        }
    } catch (error) {
        console.error('Помилка імпорту:', error);
        alert('Помилка імпорту даних: ' + error.message);
    }
}

// ========== ІНФОРМАЦІЯ ПРО СХОВИЩЕ ==========

async function displayStorageInfo() {
    try {
        const materials = await getAllMaterials();
        const fileMaterials = materials.filter(m => m.type === 'file');
        const linkMaterials = materials.filter(m => m.type === 'link');
        
        const totalFiles = fileMaterials.length;
        const totalLinks = linkMaterials.length;
        
        let totalFileSize = 0;
        let largeFilesCount = 0;
        
        fileMaterials.forEach(material => {
            if (material.fileInfo && material.fileInfo.fileSize) {
                const sizeInBytes = parseFileSize(material.fileInfo.fileSize);
                totalFileSize += sizeInBytes;
                
                if (material.fileInfo.isLargeFile) {
                    largeFilesCount++;
                }
            }
        });
        
        const statsContainer = document.getElementById('storage-stats');
        statsContainer.innerHTML = `
            <div class="stat-item">
                <div class="stat-value">${totalFiles}</div>
                <div class="stat-label">Файлів</div>
            </div>
            <div class="stat-item">
                <div class="stat-value">${totalLinks}</div>
                <div class="stat-label">Посилань</div>
            </div>
            <div class="stat-item">
                <div class="stat-value">${formatFileSize(totalFileSize)}</div>
                <div class="stat-label">Загальний розмір</div>
            </div>
            <div class="stat-item">
                <div class="stat-value">${largeFilesCount}</div>
                <div class="stat-label">Великих файлів</div>
            </div>
        `;
        
    } catch (error) {
        console.error('Помилка відображення інформації про сховище:', error);
    }
}

// ========== GITHUB GIST ФУНКЦІОНАЛ ==========

function saveToken() {
    const token = document.getElementById('github-token').value;
    if (token) {
        localStorage.setItem(GIST_TOKEN_KEY, token);
        showGistStatus('Токен збережено успішно!', 'success');
    }
}

function loadSavedToken() {
    const savedToken = localStorage.getItem(GIST_TOKEN_KEY);
    if (savedToken) {
        document.getElementById('github-token').value = savedToken;
    }
}

function clearGistToken() {
    localStorage.removeItem(GIST_TOKEN_KEY);
    localStorage.removeItem(GIST_ID_KEY);
    document.getElementById('github-token').value = '';
    showGistStatus('Токен видалено!', 'success');
}

function showGistStatus(message, type) {
    const statusElement = document.getElementById('gist-status');
    statusElement.textContent = message;
    statusElement.className = `gist-status ${type}`;
    
    setTimeout(() => {
        statusElement.textContent = '';
        statusElement.className = 'gist-status';
    }, 5000);
}

async function saveToGist() {
    const token = document.getElementById('github-token').value;
    if (!token) {
        showGistStatus('Будь ласка, введіть GitHub токен', 'error');
        return;
    }
    
    try {
        const materials = await getAllMaterials();
        const exportData = materials.map(material => {
            if (material.type === 'file') {
                return {
                    ...material,
                    data: null,
                    fileInfo: material.fileInfo || {}
                };
            }
            return material;
        });
        
        const dataStr = JSON.stringify(exportData, null, 2);
        const gistId = localStorage.getItem(GIST_ID_KEY);
        
        let gistUrl;
        if (gistId) {
            gistUrl = await updateGist(token, gistId, dataStr);
        } else {
            gistUrl = await createGist(token, dataStr);
        }
        
        showGistStatus(`Дані успішно збережено на хмарі! <a href="${gistUrl}" target="_blank" class="gist-link">Переглянути Gist</a>`, 'success');
        
    } catch (error) {
        console.error('Помилка збереження на Gist:', error);
        showGistStatus('Помилка збереження на хмарі: ' + error.message, 'error');
    }
}

async function loadFromGist() {
    const token = document.getElementById('github-token').value;
    if (!token) {
        showGistStatus('Будь ласка, введіть GitHub токен', 'error');
        return;
    }
    
    try {
        const gistId = localStorage.getItem(GIST_ID_KEY);
        if (!gistId) {
            showGistStatus('Немає збережених даних на хмарі', 'error');
            return;
        }
        
        const data = await getGist(token, gistId);
        const importedData = JSON.parse(data);
        
        if (!Array.isArray(importedData)) {
            throw new Error('Невірний формат даних з хмари');
        }
        
        if (confirm(`Ви впевнені, що хочете завантажити ${importedData.length} матеріалів з хмари? Поточні дані будуть видалені.`)) {
            await clearAllMaterials();
            
            let importedCount = 0;
            let errors = [];
            
            for (const material of importedData) {
                try {
                    await saveMaterial(material);
                    importedCount++;
                } catch (error) {
                    console.error('Помилка імпорту матеріалу:', error);
                    errors.push(material.title || 'Невідомий матеріал');
                }
            }
            
            let message = `Успішно завантажено ${importedCount} з ${importedData.length} матеріалів з хмари.`;
            
            if (errors.length > 0) {
                message += `\n\nПомилки при завантаженні: ${errors.join(', ')}`;
            }
            
            showGistStatus(message, 'success');
            
            displayMaterials();
            displayStorageInfo();
        }
        
    } catch (error) {
        console.error('Помилка завантаження з Gist:', error);
        showGistStatus('Помилка завантаження з хмари: ' + error.message, 'error');
    }
}

async function createGist(token, content) {
    const response = await fetch('https://api.github.com/gists', {
        method: 'POST',
        headers: {
            'Authorization': `token ${token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            description: 'Math Library Backup',
            public: false,
            files: {
                'math_library_backup.json': {
                    content: content
                }
            }
        })
    });
    
    if (!response.ok) {
        throw new Error(`Помилка створення Gist: ${response.status}`);
    }
    
    const gist = await response.json();
    localStorage.setItem(GIST_ID_KEY, gist.id);
    return gist.html_url;
}

async function updateGist(token, gistId, content) {
    const response = await fetch(`https://api.github.com/gists/${gistId}`, {
        method: 'PATCH',
        headers: {
            'Authorization': `token ${token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            description: 'Math Library Backup (Updated)',
            files: {
                'math_library_backup.json': {
                    content: content
                }
            }
        })
    });
    
    if (!response.ok) {
        throw new Error(`Помилка оновлення Gist: ${response.status}`);
    }
    
    const gist = await response.json();
    return gist.html_url;
}

async function getGist(token, gistId) {
    const response = await fetch(`https://api.github.com/gists/${gistId}`, {
        headers: {
            'Authorization': `token ${token}`
        }
    });
    
    if (!response.ok) {
        throw new Error(`Помилка отримання Gist: ${response.status}`);
    }
    
    const gist = await response.json();
    return gist.files['math_library_backup.json'].content;
}

// ========== РУЧНИЙ ЕКСПОРТ/ІМПОРТ JSON ==========

async function exportToJSON() {
    try {
        const materials = await getAllMaterials();
        
        const exportData = materials.map(material => {
            if (material.type === 'file') {
                return {
                    ...material,
                    data: null,
                    fileInfo: material.fileInfo || {}
                };
            }
            return material;
        });
        
        const dataStr = JSON.stringify(exportData, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(dataBlob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = `math_library_${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        
        URL.revokeObjectURL(url);
        
        alert(`Експорт JSON завершено! Експортовано ${materials.length} матеріалів.`);
    } catch (error) {
        console.error('Помилка експорту JSON:', error);
        alert('Помилка експорту JSON: ' + error.message);
    }
}

async function importFromJSON(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    try {
        const text = await file.text();
        const importedData = JSON.parse(text);
        
        if (!Array.isArray(importedData)) {
            throw new Error('Невірний формат JSON файлу');
        }
        
        if (confirm(`Ви впевнені, що хочете імпортувати ${importedData.length} матеріалів з JSON? Поточні дані будуть видалені.`)) {
            await clearAllMaterials();
            
            let importedCount = 0;
            let errors = [];
            
            for (const material of importedData) {
                try {
                    await saveMaterial(material);
                    importedCount++;
                } catch (error) {
                    console.error('Помилка імпорту матеріалу:', error);
                    errors.push(material.title || 'Невідомий матеріал');
                }
            }
            
            let message = `Успішно імпортовано ${importedCount} з ${importedData.length} матеріалів з JSON.`;
            
            if (errors.length > 0) {
                message += `\n\nПомилки при імпорті: ${errors.join(', ')}`;
            }
            
            alert(message);
            
            displayMaterials();
            displayStorageInfo();
            
            event.target.value = '';
        }
    } catch (error) {
        console.error('Помилка імпорту JSON:', error);
        alert('Помилка імпорту JSON: ' + error.message);
    }
}