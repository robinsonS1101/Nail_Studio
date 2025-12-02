 
        // ===== CONFIGURACIÓN CON TU SHEET ID =====
        const GOOGLE_SHEETS_CONFIG = {
            API_KEY: 'AIzaSyBpDUnTZgQVb8fKQ82Jwsp7s9NcRbXKQ9c',
            BASE_URL: 'https://sheets.googleapis.com/v4/spreadsheets',
            DEFAULT_SHEET_ID: '1hZjmmKONLq1TfACtn75IuPlgHVoWF9FoiYqBcYHPG0U', // TU SHEET ID
            SHEET_NAMES: {
                SERVICES: 'Servicios',
                CLIENTS: 'Clientes',
                APPOINTMENTS: 'Citas'
            }
        };

        // ===== VARIABLES DE ESTADO =====
        let selectedService = null;
        let selectedDate = null;
        let selectedTime = null;
        let currentMonth = new Date().getMonth();
        let currentYear = new Date().getFullYear();
        let editingService = null;
        let editingAppointment = null;
        let editingClient = null;
        let activeToasts = new Set();

        // ===== BASE DE DATOS =====
        let services = [];
        let clients = [];
        let appointments = [];

        // ===== CONFIGURACIÓN GOOGLE SHEETS =====
        let sheetConfig = JSON.parse(localStorage.getItem('nailstudio_sheet_config')) || {
            sheetId: GOOGLE_SHEETS_CONFIG.DEFAULT_SHEET_ID,
            apiKey: GOOGLE_SHEETS_CONFIG.API_KEY,
            sheetNames: GOOGLE_SHEETS_CONFIG.SHEET_NAMES,
            connected: false
        };

        // ===== SISTEMA DE NOTIFICACIONES VERTICALES =====
        function showToast(message, type = 'info') {
            const container = document.getElementById('toastContainer');
            const toastId = 'toast-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
            
            const icons = { 
                success: 'check-circle', 
                error: 'exclamation-circle', 
                warning: 'exclamation-triangle', 
                info: 'info-circle' 
            };
            
            const titles = { 
                success: 'Éxito', 
                error: 'Error', 
                warning: 'Advertencia', 
                info: 'Información' 
            };
            
            const toast = document.createElement('div');
            toast.id = toastId;
            toast.className = `toast ${type}`;
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(100px)';
            
            toast.innerHTML = `
                <i class="fas fa-${icons[type]} toast-icon"></i>
                <div class="toast-content">
                    <div class="toast-title">${titles[type]}</div>
                    <div class="toast-message">${message}</div>
                </div>
            `;
            
            container.appendChild(toast);
            
            // Agregar al conjunto de toasts activos
            activeToasts.add(toastId);
            
            // Actualizar clase de overflow si hay muchas notificaciones
            if (activeToasts.size > 5) {
                container.classList.add('toast-overflow');
            }
            
            // Animación de entrada
            setTimeout(() => {
                toast.style.opacity = '1';
                toast.style.transform = 'translateX(0)';
            }, 10);
            
            // Configurar eliminación automática
            const autoRemoveTimeout = setTimeout(() => {
                removeToast(toastId);
            }, 4000);
            
            // Configurar click para cerrar
            toast.addEventListener('click', () => {
                clearTimeout(autoRemoveTimeout);
                removeToast(toastId);
            });
        }

        function removeToast(toastId) {
            const toast = document.getElementById(toastId);
            if (!toast) return;
            
            // Animación de salida
            toast.classList.add('slide-out');
            
            // Eliminar después de la animación
            setTimeout(() => {
                if (toast.parentElement) {
                    toast.remove();
                }
                
                // Remover del conjunto
                activeToasts.delete(toastId);
                
                // Actualizar clase de overflow
                const container = document.getElementById('toastContainer');
                if (activeToasts.size <= 5) {
                    container.classList.remove('toast-overflow');
                }
            }, 300);
        }

        // ===== INICIALIZACIÓN MEJORADA =====
        document.addEventListener('DOMContentLoaded', async function() {
            console.log('✅ Sistema iniciado con Sheet ID:', sheetConfig.sheetId);
            
            setupEventListeners();
            
            // Siempre cargar datos locales primero para que la aplicación funcione
            cargarDatosLocales();
            
            // Generar UI
            generateCalendar();
            generateTimes();
            
            // Intentar conexión con Google Sheets en segundo plano
            if (sheetConfig.sheetId && sheetConfig.connected) {
                setTimeout(async () => {
                    try {
                        await verificarYConectarGoogleSheets();
                    } catch (error) {
                        console.log('⚠️ Conexión diferida falló, continuando con datos locales');
                    }
                }, 1000);
            }
            
            closeModal('loginModal');
        });

        // ===== FUNCIÓN MEJORADA DE CONEXIÓN =====
        async function verificarYConectarGoogleSheets() {
            if (!sheetConfig.sheetId || !sheetConfig.connected) {
                return;
            }
            
            try {
                showToast('Verificando conexión con Google Sheets...', 'info');
                
                // Verificar si la hoja existe y es accesible
                const apiKey = sheetConfig.apiKey || GOOGLE_SHEETS_CONFIG.API_KEY;
                const url = `${GOOGLE_SHEETS_CONFIG.BASE_URL}/${sheetConfig.sheetId}?key=${apiKey}`;
                
                const response = await fetch(url, { 
                    method: 'GET',
                    mode: 'cors',
                    cache: 'no-cache'
                });
                
                if (!response.ok) {
                    if (response.status === 403) {
                        throw new Error('Acceso denegado. Verifica los permisos de la hoja.');
                    } else if (response.status === 404) {
                        throw new Error('Hoja no encontrada. Verifica el Sheet ID.');
                    } else {
                        throw new Error(`Error HTTP: ${response.status}`);
                    }
                }
                
                const data = await response.json();
                console.log('✅ Google Sheets accesible:', data.properties.title);
                
                // Intentar cargar datos
                await cargarDatosDesdeSheets();
                
                sheetConfig.connected = true;
                localStorage.setItem('nailstudio_sheet_config', JSON.stringify(sheetConfig));
                
                showToast('✅ Conectado a Google Sheets', 'success');
                
            } catch (error) {
                console.error('❌ Error conectando con Google Sheets:', error.message);
                
                // Mostrar mensaje de error específico
                let errorMessage = 'No se pudo conectar con Google Sheets. ';
                
                if (error.message.includes('Acceso denegado')) {
                    errorMessage += 'La hoja no tiene permisos públicos. Compártela como "Cualquier persona con el enlace puede editar".';
                } else if (error.message.includes('Hoja no encontrada')) {
                    errorMessage += 'El Sheet ID es incorrecto o la hoja fue eliminada.';
                } else if (error.message.includes('Failed to fetch')) {
                    errorMessage += 'Problema de red o CORS. Intenta desde un servidor web (no file://).';
                } else {
                    errorMessage += 'Error: ' + error.message;
                }
                
                showToast(errorMessage, 'error');
                
                // Cambiar a modo local
                sheetConfig.connected = false;
                localStorage.setItem('nailstudio_sheet_config', JSON.stringify(sheetConfig));
                
                // Ofrecer solución
                setTimeout(() => {
                    showToast('📱 Usando datos locales. Los cambios se guardarán en tu navegador.', 'info');
                }, 2000);
            }
        }

        // ===== FUNCIONES GOOGLE SHEETS MEJORADAS =====
        async function cargarDatosDesdeSheets() {
            try {
                console.log('📥 Cargando datos desde Google Sheets...');
                
                // Verificar conexión primero
                await testConnection();
                
                // Cargar servicios
                const serviciosData = await obtenerDatosSheet(
                    sheetConfig.sheetId,
                    `${sheetConfig.sheetNames.SERVICES}!A:F`
                );
                
                if (serviciosData.values && serviciosData.values.length > 1) {
                    services = parseSheetData(serviciosData.values, [
                        'id', 'name', 'price', 'duration', 'category', 'description'
                    ]);
                    console.log(`✅ ${services.length} servicios cargados`);
                } else {
                    console.log('⚠️ No hay servicios en la hoja, usando locales');
                }
                
                // Cargar clientes
                const clientesData = await obtenerDatosSheet(
                    sheetConfig.sheetId,
                    `${sheetConfig.sheetNames.CLIENTS}!A:E`
                );
                
                if (clientesData.values && clientesData.values.length > 1) {
                    clients = parseSheetData(clientesData.values, [
                        'id', 'name', 'phone', 'email', 'notes'
                    ]);
                    console.log(`✅ ${clients.length} clientes cargados`);
                }
                
                // Cargar citas
                const citasData = await obtenerDatosSheet(
                    sheetConfig.sheetId,
                    `${sheetConfig.sheetNames.APPOINTMENTS}!A:M`
                );
                
                if (citasData.values && citasData.values.length > 1) {
                    appointments = parseSheetData(citasData.values, [
                        'id', 'clientId', 'clientName', 'clientPhone', 'serviceId', 
                        'serviceName', 'price', 'duration', 'date', 'time', 
                        'status', 'notes', 'createdAt'
                    ]);
                    console.log(`✅ ${appointments.length} citas cargadas`);
                }
                
                // Si no hay datos, crear estructura básica
                if (services.length === 0 && clients.length === 0) {
                    console.log('📝 Creando estructura básica en Google Sheets...');
                    await crearEstructuraBasica();
                    await crearDatosEjemplo();
                }
                
                loadServices();
                
            } catch (error) {
                console.error('❌ Error cargando datos:', error);
                throw error;
            }
        }

        async function testConnection() {
            const apiKey = sheetConfig.apiKey || GOOGLE_SHEETS_CONFIG.API_KEY;
            const url = `${GOOGLE_SHEETS_CONFIG.BASE_URL}/${sheetConfig.sheetId}?key=${apiKey}`;
            
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Error de conexión: ${response.status}`);
            }
            
            return await response.json();
        }

        async function obtenerDatosSheet(sheetId, range) {
            const apiKey = sheetConfig.apiKey || GOOGLE_SHEETS_CONFIG.API_KEY;
            const url = `${GOOGLE_SHEETS_CONFIG.BASE_URL}/${sheetId}/values/${range}?key=${apiKey}`;
            
            console.log(`🌐 Consultando: ${range}`);
            
            const response = await fetch(url);
            if (!response.ok) {
                // Si falla, devolver array vacío
                if (response.status === 400) {
                    console.log(`⚠️ Rango ${range} no existe o está vacío`);
                    return { values: [] };
                }
                throw new Error(`Error HTTP: ${response.status}`);
            }
            return await response.json();
        }

        async function crearEstructuraBasica() {
            try {
                // Crear encabezados para cada hoja
                const encabezadosServicios = [['ID', 'Nombre', 'Precio', 'Duración', 'Categoría', 'Descripción']];
                const encabezadosClientes = [['ID', 'Nombre', 'Teléfono', 'Email', 'Notas']];
                const encabezadosCitas = [[
                    'ID', 'ClienteID', 'NombreCliente', 'TeléfonoCliente', 'ServicioID', 
                    'NombreServicio', 'Precio', 'Duración', 'Fecha', 'Hora', 
                    'Estado', 'Notas', 'Creado'
                ]];
                
                // Guardar encabezados
                await guardarDatosEnSheet(sheetConfig.sheetId, 'Servicios!A1', encabezadosServicios);
                await guardarDatosEnSheet(sheetConfig.sheetId, 'Clientes!A1', encabezadosClientes);
                await guardarDatosEnSheet(sheetConfig.sheetId, 'Citas!A1', encabezadosCitas);
                
                console.log('✅ Estructura básica creada');
                
            } catch (error) {
                console.error('Error creando estructura:', error);
                throw error;
            }
        }

        async function crearDatosEjemplo() {
            try {
                // Datos de ejemplo
                const serviciosEjemplo = [
                    [1, 'Manicure Tradicional', 180, 45, 'manos', 'Limpieza, corte y esmaltado básico'],
                    [2, 'Pedicure Tradicional', 220, 60, 'pies', 'Cuidado completo de pies'],
                    [3, 'Uñas Acrílicas', 450, 90, 'especiales', 'Uñas acrílicas completas']
                ];
                
                const clientesEjemplo = [
                    [1, 'Cliente Ejemplo', '555-1234', 'cliente@email.com', 'Cliente frecuente']
                ];
                
                // Agregar encabezados
                serviciosEjemplo.unshift(['ID', 'Nombre', 'Precio', 'Duración', 'Categoría', 'Descripción']);
                clientesEjemplo.unshift(['ID', 'Nombre', 'Teléfono', 'Email', 'Notas']);
                
                // Guardar datos de ejemplo
                await guardarDatosEnSheet(sheetConfig.sheetId, 'Servicios!A1', serviciosEjemplo);
                await guardarDatosEnSheet(sheetConfig.sheetId, 'Clientes!A1', clientesEjemplo);
                
                console.log('✅ Datos de ejemplo creados');
                
                // Recargar datos
                await cargarDatosDesdeSheets();
                
            } catch (error) {
                console.error('Error creando datos de ejemplo:', error);
                throw error;
            }
        }

        async function guardarDatosEnSheet(sheetId, range, data) {
            const apiKey = sheetConfig.apiKey || GOOGLE_SHEETS_CONFIG.API_KEY;
            const url = `${GOOGLE_SHEETS_CONFIG.BASE_URL}/${sheetId}/values/${range}?valueInputOption=RAW&key=${apiKey}`;
            
            const body = {
                values: data
            };
            
            console.log(`💾 Guardando en: ${range}`);
            
            const response = await fetch(url, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(body)
            });
            
            if (!response.ok) {
                throw new Error(`Error guardando datos: ${response.status}`);
            }
            
            return await response.json();
        }

        function parseSheetData(sheetValues, headers) {
            if (!sheetValues || sheetValues.length <= 1) return [];
            
            const data = [];
            
            // Saltar encabezados (primera fila)
            for (let i = 1; i < sheetValues.length; i++) {
                const row = sheetValues[i];
                const item = {};
                
                headers.forEach((header, index) => {
                    let value = row[index] || '';
                    
                    // Convertir tipos de datos
                    if (header === 'id' || header === 'price' || header === 'duration' || header === 'clientId' || header === 'serviceId') {
                        value = parseInt(value) || 0;
                    }
                    
                    item[header] = value;
                });
                
                // Solo agregar si tiene datos válidos
                if (item.name && item.name.trim() !== '') {
                    data.push(item);
                }
            }
            
            return data;
        }

        function convertirADatosSheet(data, headers) {
            const sheetData = [headers]; // Encabezados
            
            data.forEach(item => {
                const row = headers.map(header => item[header] || '');
                sheetData.push(row);
            });
            
            return sheetData;
        }

        // ===== CRUD CON GOOGLE SHEETS =====
        async function guardarServicios() {
            try {
                if (sheetConfig.connected && sheetConfig.sheetId) {
                    const data = convertirADatosSheet(services, [
                        'id', 'name', 'price', 'duration', 'category', 'description'
                    ]);
                    
                    await guardarDatosEnSheet(
                        sheetConfig.sheetId,
                        `${sheetConfig.sheetNames.SERVICES}!A:F`,
                        data
                    );
                    console.log('✅ Servicios guardados en Google Sheets');
                }
                
                // Siempre guardar en localStorage como respaldo
                localStorage.setItem('nailstudio_services', JSON.stringify(services));
                
            } catch (error) {
                console.error('Error guardando servicios:', error);
                // Fallback a localStorage
                localStorage.setItem('nailstudio_services', JSON.stringify(services));
                showToast('⚠️ Error guardando en Google Sheets, usando almacenamiento local', 'warning');
            }
        }

        async function guardarClientes() {
            try {
                if (sheetConfig.connected && sheetConfig.sheetId) {
                    const data = convertirADatosSheet(clients, [
                        'id', 'name', 'phone', 'email', 'notes'
                    ]);
                    
                    await guardarDatosEnSheet(
                        sheetConfig.sheetId,
                        `${sheetConfig.sheetNames.CLIENTS}!A:E`,
                        data
                    );
                    console.log('✅ Clientes guardados en Google Sheets');
                }
                
                localStorage.setItem('nailstudio_clients', JSON.stringify(clients));
                
            } catch (error) {
                console.error('Error guardando clientes:', error);
                localStorage.setItem('nailstudio_clients', JSON.stringify(clients));
            }
        }

        async function guardarCitas() {
            try {
                if (sheetConfig.connected && sheetConfig.sheetId) {
                    const data = convertirADatosSheet(appointments, [
                        'id', 'clientId', 'clientName', 'clientPhone', 'serviceId', 
                        'serviceName', 'price', 'duration', 'date', 'time', 
                        'status', 'notes', 'createdAt'
                    ]);
                    
                    await guardarDatosEnSheet(
                        sheetConfig.sheetId,
                        `${sheetConfig.sheetNames.APPOINTMENTS}!A:M`,
                        data
                    );
                    console.log('✅ Citas guardadas en Google Sheets');
                }
                
                localStorage.setItem('nailstudio_appointments', JSON.stringify(appointments));
                
            } catch (error) {
                console.error('Error guardando citas:', error);
                localStorage.setItem('nailstudio_appointments', JSON.stringify(appointments));
            }
        }

        // ===== FUNCIONES DE LA APLICACIÓN =====
        function loadServices() {
            const scrollContainer = document.getElementById('servicesScroll');
            const gridContainer = document.getElementById('servicesGrid');
            
            if (scrollContainer) {
                scrollContainer.innerHTML = '';
                services.forEach(service => {
                    const item = document.createElement('div');
                    item.className = 'service-card';
                    item.innerHTML = `
                        <div class="service-icon">
                            <i class="fas fa-spa"></i>
                        </div>
                        <div class="service-name">${service.name}</div>
                        <div class="service-price">$${service.price}</div>
                        <div class="service-duration">${service.duration} min</div>
                    `;
                    item.addEventListener('click', () => selectService(service.id, item));
                    scrollContainer.appendChild(item);
                });
                
                if (services.length > 0) {
                    setTimeout(() => {
                        const firstItem = scrollContainer.querySelector('.service-card');
                        if (firstItem) {
                            selectService(services[0].id, firstItem);
                        }
                    }, 100);
                }
            }
            
            if (gridContainer) {
                gridContainer.innerHTML = '';
                services.forEach(service => {
                    const item = document.createElement('div');
                    item.className = 'service-card';
                    item.innerHTML = `
                        <div class="service-icon">
                            <i class="fas fa-spa"></i>
                        </div>
                        <div class="service-name">${service.name}</div>
                        <div class="service-price">$${service.price}</div>
                        <div class="service-duration">${service.duration} min</div>
                    `;
                    item.addEventListener('click', () => {
                        selectService(service.id, item);
                        document.getElementById('booking').scrollIntoView({ behavior: 'smooth' });
                    });
                    gridContainer.appendChild(item);
                });
            }
        }

        function selectService(serviceId, element) {
            document.querySelectorAll('.service-card').forEach(item => {
                item.classList.remove('selected');
            });
            
            selectedService = services.find(s => s.id === serviceId);
            if (element) {
                element.classList.add('selected');
            }
            
            showToast(`${selectedService.name} seleccionado`, 'info');
        }

        function cargarDatosLocales() {
            services = JSON.parse(localStorage.getItem('nailstudio_services')) || [];
            clients = JSON.parse(localStorage.getItem('nailstudio_clients')) || [];
            appointments = JSON.parse(localStorage.getItem('nailstudio_appointments')) || [];

            // Si no hay datos, crear datos de ejemplo
            if (services.length === 0) {
                services = [
                    { id: 1, name: 'Manicure Tradicional', price: 180, duration: 45, category: 'manos', description: 'Limpieza, corte y esmaltado básico' },
                    { id: 2, name: 'Pedicure Tradicional', price: 220, duration: 60, category: 'pies', description: 'Cuidado completo de pies' },
                    { id: 3, name: 'Uñas Press-On', price: 350, duration: 75, category: 'decorativas', description: 'Uñas postizas personalizadas' },
                    { id: 4, name: 'Técnica Dipping', price: 450, duration: 90, category: 'especiales', description: 'Técnica con polvo acrílico' },
                    { id: 5, name: 'Uñas Semipermanentes', price: 300, duration: 60, category: 'manos', description: 'Esmaltado de larga duración' },
                    { id: 6, name: 'Pedicure Semipermanente', price: 280, duration: 60, category: 'pies', description: 'Esmaltado duradero para pies' },
                    { id: 7, name: 'Acrílicas Full Set', price: 550, duration: 120, category: 'especiales', description: 'Uñas acrílicas completas' },
                    { id: 8, name: 'Combo Premium', price: 650, duration: 150, category: 'especiales', description: 'Servicio completo manos y pies' }
                ];
            }

            if (clients.length === 0) {
                clients = [
                    { id: 1, name: 'María González', phone: '555-0101', email: 'maria@email.com', notes: 'Cliente frecuente' },
                    { id: 2, name: 'Ana Rodríguez', phone: '555-0102', email: 'ana@email.com', notes: 'Prefiere uñas cortas' },
                    { id: 3, name: 'Carlos Sánchez', phone: '555-0103', email: 'carlos@email.com', notes: 'Nuevo cliente' }
                ];
            }

            loadServices();
            console.log('📱 Datos locales cargados:', {
                servicios: services.length,
                clientes: clients.length,
                citas: appointments.length
            });
        }

        // ===== CALENDARIO =====
        function generateCalendar() {
            const container = document.querySelector('.calendar-container');
            if (!container) return;
            
            const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
            const weekdays = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
            
            container.innerHTML = `
                <div class="calendar-header">
                    <button class="calendar-nav" onclick="changeMonth(-1)">
                        <i class="fas fa-chevron-left"></i>
                    </button>
                    <div class="calendar-title">${months[currentMonth]} ${currentYear}</div>
                    <button class="calendar-nav" onclick="changeMonth(1)">
                        <i class="fas fa-chevron-right"></i>
                    </button>
                </div>
                <div class="calendar-weekdays">
                    ${weekdays.map(day => `<div class="calendar-weekday">${day}</div>`).join('')}
                </div>
                <div class="calendar-days" id="calendarDays">
                    <!-- Días se generan aquí -->
                </div>
            `;
            
            generateCalendarDays();
        }

        function generateCalendarDays() {
            const container = document.getElementById('calendarDays');
            if (!container) return;
            
            container.innerHTML = '';
            
            const firstDay = new Date(currentYear, currentMonth, 1);
            const lastDay = new Date(currentYear, currentMonth + 1, 0);
            const daysInMonth = lastDay.getDate();
            const firstDayIndex = firstDay.getDay();
            
            const today = new Date();
            const todayWithoutTime = new Date(today.getFullYear(), today.getMonth(), today.getDate());
            
            // Días del mes anterior
            const prevMonthLastDay = new Date(currentYear, currentMonth, 0).getDate();
            for (let i = firstDayIndex - 1; i >= 0; i--) {
                const day = document.createElement('div');
                day.className = 'calendar-day disabled';
                day.textContent = prevMonthLastDay - i;
                container.appendChild(day);
            }
            
            // Días del mes actual
            for (let day = 1; day <= daysInMonth; day++) {
                const date = new Date(currentYear, currentMonth, day);
                const dateWithoutTime = new Date(currentYear, currentMonth, day);
                const dateStr = `${currentYear}-${(currentMonth + 1).toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
                
                const dayElement = document.createElement('div');
                dayElement.className = 'calendar-day';
                dayElement.textContent = day;
                dayElement.dataset.date = dateStr;
                
                // Verificar si es fin de semana
                const dayOfWeek = date.getDay();
                if (dayOfWeek === 0 || dayOfWeek === 6) {
                    dayElement.classList.add('weekend');
                }
                
                // Verificar si es hoy
                if (dateWithoutTime.getTime() === todayWithoutTime.getTime()) {
                    dayElement.classList.add('today');
                }
                
                // Verificar si es fecha pasada
                if (dateWithoutTime < todayWithoutTime) {
                    dayElement.classList.add('past');
                }
                
                // Verificar si es la fecha seleccionada
                if (dateStr === selectedDate) {
                    dayElement.classList.add('selected');
                }
                
                // Solo permitir clic en fechas futuras o hoy
                if (dateWithoutTime >= todayWithoutTime) {
                    dayElement.addEventListener('click', () => selectCalendarDate(dateStr, dayElement));
                } else {
                    dayElement.classList.add('disabled');
                }
                
                container.appendChild(dayElement);
            }
            
            // Días del próximo mes
            const totalCells = 42;
            const nextMonthDays = totalCells - (firstDayIndex + daysInMonth);
            for (let i = 1; i <= nextMonthDays; i++) {
                const day = document.createElement('div');
                day.className = 'calendar-day disabled';
                day.textContent = i;
                container.appendChild(day);
            }
            
            updateSelectedDateDisplay();
        }

        function changeMonth(direction) {
            currentMonth += direction;
            if (currentMonth > 11) {
                currentMonth = 0;
                currentYear++;
            } else if (currentMonth < 0) {
                currentMonth = 11;
                currentYear--;
            }
            generateCalendar();
        }

        function selectCalendarDate(dateStr, element) {
            if (element.classList.contains('disabled') || element.classList.contains('past')) {
                return;
            }
            
            document.querySelectorAll('.calendar-day').forEach(day => {
                day.classList.remove('selected');
            });
            
            element.classList.add('selected');
            
            const [year, month, day] = dateStr.split('-');
            const localDate = new Date(year, month - 1, day, 12, 0, 0);
            
            selectedDate = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
            
            document.getElementById('selectedDate').value = selectedDate;
            updateSelectedDateDisplay();
            
            updateTimeSlots();
            
            const formatted = localDate.toLocaleDateString('es-ES', { 
                weekday: 'long', 
                day: 'numeric', 
                month: 'long', 
                year: 'numeric' 
            });
            showToast(`Fecha seleccionada: ${formatted}`, 'info');
        }

        function updateSelectedDateDisplay() {
            const display = document.getElementById('selectedDateDisplay');
            if (!display) return;
            
            if (selectedDate) {
                const [year, month, day] = selectedDate.split('-');
                const date = new Date(year, month - 1, day, 12, 0, 0);
                
                const formatted = date.toLocaleDateString('es-ES', { 
                    weekday: 'long', 
                    day: 'numeric', 
                    month: 'long', 
                    year: 'numeric' 
                });
                display.innerHTML = `<i class="fas fa-calendar-check"></i> ${formatted}`;
                display.style.display = 'block';
            } else {
                display.style.display = 'none';
            }
        }

        function generateTimes() {
            const container = document.getElementById('timeGrid');
            if (!container) return;
            
            container.innerHTML = '';
            
            for (let hour = 9; hour <= 19; hour++) {
                const time = `${hour}:00`;
                const timeOption = document.createElement('div');
                timeOption.className = 'time-option';
                timeOption.textContent = time;
                timeOption.dataset.time = time;
                timeOption.addEventListener('click', () => selectTime(time, timeOption));
                container.appendChild(timeOption);
            }
            
            updateTimeSlots();
        }

        function updateTimeSlots() {
            if (!selectedDate) return;
            
            const timeOptions = document.querySelectorAll('.time-option');
            const lunchStart = 14;
            const lunchEnd = 15;
            
            timeOptions.forEach(option => {
                option.classList.remove('selected', 'occupied');
                
                const time = option.dataset.time;
                const hour = parseInt(time.split(':')[0]);
                
                // Marcar horario de almuerzo
                if (hour >= lunchStart && hour < lunchEnd) {
                    option.classList.add('occupied');
                    return;
                }
                
                const [year, month, day] = selectedDate.split('-');
                const date = new Date(year, month - 1, day);
                const dayOfWeek = date.getDay();
                
                // Horarios especiales por día
                if (dayOfWeek === 0) { // Domingo
                    if (hour < 11 || hour > 16) {
                        option.classList.add('occupied');
                        return;
                    }
                } else if (dayOfWeek === 6) { // Sábado
                    if (hour < 10 || hour > 18) {
                        option.classList.add('occupied');
                        return;
                    }
                } else { // Lunes a Viernes
                    if (hour < 9 || hour > 20) {
                        option.classList.add('occupied');
                        return;
                    }
                }
                
                // Marcar horarios ocupados
                const isOccupied = appointments.some(app => 
                    app.date === selectedDate && 
                    app.time === time &&
                    app.status !== 'cancelled'
                );
                
                if (isOccupied) {
                    option.classList.add('occupied');
                }
            });
            
            const firstAvailable = document.querySelector('.time-option:not(.occupied)');
            if (firstAvailable && !selectedTime) {
                selectTime(firstAvailable.dataset.time, firstAvailable);
            }
        }

        function selectTime(time, element) {
            if (element && element.classList.contains('occupied')) {
                showToast('Este horario no está disponible', 'warning');
                return;
            }
            
            document.querySelectorAll('.time-option').forEach(option => {
                option.classList.remove('selected');
            });
            
            selectedTime = time;
            if (element) {
                element.classList.add('selected');
            }
            
            showToast(`Hora: ${time}`, 'info');
        }

        function setupEventListeners() {
            // Formulario de reserva
            document.getElementById('bookingForm').addEventListener('submit', function(e) {
                e.preventDefault();
                bookAppointment();
            });

            // Login
            document.getElementById('loginForm').addEventListener('submit', function(e) {
                e.preventDefault();
                const username = this.querySelector('input[type="text"]').value;
                const password = this.querySelector('input[type="password"]').value;
                
                if (username === 'admin' && password === 'admin123') {
                    closeModal('loginModal');
                    showAdminPanel();
                    showToast('Bienvenido al panel admin', 'success');
                } else {
                    showToast('Credenciales incorrectas', 'error');
                }
            });

            // Formularios CRUD
            document.getElementById('serviceForm').addEventListener('submit', function(e) {
                e.preventDefault();
                saveService();
            });

            document.getElementById('appointmentForm').addEventListener('submit', function(e) {
                e.preventDefault();
                saveAppointment();
            });

            document.getElementById('clientForm').addEventListener('submit', function(e) {
                e.preventDefault();
                saveClient();
            });

            // Tabs admin
            document.querySelectorAll('.admin-tab').forEach(tab => {
                tab.addEventListener('click', function() {
                    if (this.dataset.tab) {
                        document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
                        this.classList.add('active');
                        loadAdminTab(this.dataset.tab);
                    }
                });
            });

            // Cerrar modal al hacer clic fuera
            document.querySelectorAll('.modal').forEach(modal => {
                modal.addEventListener('click', function(e) {
                    if (e.target === this) {
                        closeModal(this.id);
                    }
                });
            });

            // Cerrar modal con ESC
            document.addEventListener('keydown', function(e) {
                if (e.key === 'Escape') {
                    closeModal('loginModal');
                    closeModal('sheetsModal');
                    closeModal('serviceModal');
                    closeModal('appointmentModal');
                    closeModal('clientModal');
                }
            });
        }

        async function bookAppointment() {
            const clientName = document.getElementById('clientName').value.trim();
            const clientPhone = document.getElementById('clientPhone').value.trim();
            const notes = document.getElementById('notes').value.trim();
            const formSelectedDate = document.getElementById('selectedDate').value;
            
            // Validaciones
            if (!clientName || !clientPhone) {
                showToast('Completa todos los campos obligatorios', 'warning');
                return;
            }
            
            if (!selectedService) {
                showToast('Selecciona un servicio', 'warning');
                return;
            }
            
            if (!formSelectedDate) {
                showToast('Selecciona una fecha en el calendario', 'warning');
                return;
            }
            
            if (formSelectedDate !== selectedDate) {
                showToast('Error: La fecha no coincide', 'error');
                generateCalendar();
                return;
            }
            
            if (!selectedTime) {
                showToast('Selecciona una hora', 'warning');
                return;
            }
            
            const [year, month, day] = selectedDate.split('-');
            const selectedDateObj = new Date(year, month - 1, day);
            const today = new Date();
            const todayWithoutTime = new Date(today.getFullYear(), today.getMonth(), today.getDate());
            
            if (selectedDateObj < todayWithoutTime) {
                showToast('No puedes reservar en fechas pasadas', 'error');
                generateCalendar();
                return;
            }
            
            // Verificar disponibilidad
            const isTimeOccupied = appointments.some(app => 
                app.date === selectedDate && 
                app.time === selectedTime &&
                app.status !== 'cancelled'
            );
            
            if (isTimeOccupied) {
                showToast('Este horario ya está ocupado', 'error');
                updateTimeSlots();
                return;
            }
            
            // Buscar o crear cliente
            let client = clients.find(c => c.phone === clientPhone);
            if (!client) {
                client = {
                    id: Date.now(),
                    name: clientName,
                    phone: clientPhone,
                    email: '',
                    notes: ''
                };
                clients.push(client);
                await guardarClientes();
            }
            
            // Crear cita
            const newAppointment = {
                id: Date.now(),
                clientId: client.id,
                clientName: clientName,
                clientPhone: clientPhone,
                serviceId: selectedService.id,
                serviceName: selectedService.name,
                price: selectedService.price,
                duration: selectedService.duration,
                date: selectedDate,
                time: selectedTime,
                status: 'pending',
                notes: notes,
                createdAt: new Date().toISOString()
            };
            
            appointments.push(newAppointment);
            await guardarCitas();
            
            // Limpiar formulario
            document.getElementById('bookingForm').reset();
            selectedDate = null;
            selectedTime = null;
            selectedService = null;
            
            // Actualizar UI
            generateCalendar();
            updateTimeSlots();
            loadServices();
            
            showToast('¡Cita agendada exitosamente!', 'success');
            
            // Actualizar panel admin
            if (document.getElementById('adminPanel').style.display === 'block') {
                loadAdminTab('dashboard');
            }
        }

        // ===== FUNCIONES DE MODALES =====
        function showLoginModal() {
            document.getElementById('loginModal').classList.add('active');
            setTimeout(() => {
                document.querySelector('#loginForm input[type="text"]').focus();
            }, 100);
        }

        function closeModal(modalId) {
            document.getElementById(modalId).classList.remove('active');
        }

        function configurarGoogleSheets() {
            document.getElementById('sheetsModal').classList.add('active');
            
            // Cargar configuración actual
            document.getElementById('sheetId').value = sheetConfig.sheetId;
            document.getElementById('sheetServices').value = sheetConfig.sheetNames.SERVICES;
            document.getElementById('sheetClients').value = sheetConfig.sheetNames.CLIENTS;
            document.getElementById('sheetAppointments').value = sheetConfig.sheetNames.APPOINTMENTS;
            document.getElementById('apiKey').value = sheetConfig.apiKey || '';
        }

        async function conectarGoogleSheets() {
            const sheetId = document.getElementById('sheetId').value.trim();
            const apiKey = document.getElementById('apiKey').value.trim();
            
            if (!sheetId) {
                showToast('Ingresa el ID de Google Sheets', 'warning');
                return;
            }
            
            // Actualizar configuración
            sheetConfig = {
                sheetId: sheetId,
                apiKey: apiKey || GOOGLE_SHEETS_CONFIG.API_KEY,
                sheetNames: {
                    SERVICES: document.getElementById('sheetServices').value || 'Servicios',
                    CLIENTS: document.getElementById('sheetClients').value || 'Clientes',
                    APPOINTMENTS: document.getElementById('sheetAppointments').value || 'Citas'
                },
                connected: true
            };
            
            // Guardar configuración
            localStorage.setItem('nailstudio_sheet_config', JSON.stringify(sheetConfig));
            
            // Cerrar modal
            closeModal('sheetsModal');
            
            // Intentar conectar
            showToast('Conectando con Google Sheets...', 'info');
            
            try {
                await verificarYConectarGoogleSheets();
                
                // Recargar panel admin
                if (document.getElementById('adminPanel').style.display === 'block') {
                    loadAdminTab('dashboard');
                }
                
            } catch (error) {
                console.error('Error en conexión:', error);
            }
        }

        function usarDatosLocales() {
            sheetConfig.connected = false;
            localStorage.setItem('nailstudio_sheet_config', JSON.stringify(sheetConfig));
            closeModal('sheetsModal');
            cargarDatosLocales();
            showToast('📱 Usando datos locales. Los cambios se guardarán en tu navegador.', 'info');
            
            // Recargar panel admin si está activo
            if (document.getElementById('adminPanel').style.display === 'block') {
                loadAdminTab('dashboard');
            }
        }

        // ===== FUNCIONES DEL PANEL ADMIN =====
        function showAdminPanel() {
            document.getElementById('publicApp').style.display = 'none';
            document.getElementById('adminPanel').style.display = 'block';
            loadAdminTab('dashboard');
        }

        function goBackToSite() {
            document.getElementById('adminPanel').style.display = 'none';
            document.getElementById('publicApp').style.display = 'block';
        }

        function logoutAdmin() {
            if (confirm('¿Cerrar sesión del panel admin?')) {
                goBackToSite();
                showToast('Sesión cerrada', 'info');
            }
        }

        function loadAdminTab(tabName) {
            const container = document.getElementById('adminContent');
            
            switch(tabName) {
                case 'dashboard':
                    loadAdminDashboard(container);
                    break;
                case 'appointments':
                    loadAdminAppointments(container);
                    break;
                case 'clients':
                    loadAdminClients(container);
                    break;
                case 'services':
                    loadAdminServices(container);
                    break;
                case 'sheets':
                    loadSheetsTab(container);
                    break;
            }
        }

        function loadAdminDashboard(container) {
            const today = new Date().toISOString().split('T')[0];
            const todayApps = appointments.filter(a => a.date === today).length;
            
            const currentMonth = new Date().getMonth();
            const currentYear = new Date().getFullYear();
            const monthlyRevenue = appointments
                .filter(a => {
                    const appDate = new Date(a.date);
                    return appDate.getMonth() === currentMonth && 
                           appDate.getFullYear() === currentYear &&
                           (a.status === 'completed' || a.status === 'confirmed');
                })
                .reduce((sum, a) => sum + a.price, 0);
            
            const connectionStatus = sheetConfig.connected ? 
                `<span style="color: #0F9D58; font-weight: 600;">✓ Conectado a Google Sheets</span>` : 
                `<span style="color: #DB4437; font-weight: 600;">✗ Modo Local</span>`;
            
            container.innerHTML = `
                <div class="container">
                    <div style="background: var(--gray-light); border-radius: var(--radius-md); padding: var(--space-md); margin-bottom: var(--space-lg);">
                        <div class="d-flex justify-between align-center">
                            <div>
                                <strong>Estado:</strong> ${connectionStatus}
                                <br><small style="color: var(--gray); font-size: 0.75rem;">
                                    Sheet ID: ${sheetConfig.sheetId.substring(0, 20)}...
                                    ${sheetConfig.connected ? ' | ✅ Sincronizado' : ' | 📱 Solo local'}
                                </small>
                            </div>
                            <button class="btn btn-sheets btn-sm" onclick="configurarGoogleSheets()">
                                <i class="fab fa-google"></i>
                                Configurar
                            </button>
                        </div>
                    </div>
                    
                    <div class="stats-grid">
                        <div class="stat-card">
                            <div class="stat-number">${todayApps}</div>
                            <div class="stat-label">Citas Hoy</div>
                        </div>
                        <div class="stat-card">
                            <div class="stat-number">$${monthlyRevenue}</div>
                            <div class="stat-label">Ingresos Mensuales</div>
                        </div>
                        <div class="stat-card">
                            <div class="stat-number">${clients.length}</div>
                            <div class="stat-label">Clientes</div>
                        </div>
                        <div class="stat-card">
                            <div class="stat-number">${services.length}</div>
                            <div class="stat-label">Servicios</div>
                        </div>
                    </div>
                    
                    <div style="background: var(--light); border: 1px solid var(--gray-border); border-radius: var(--radius-md); padding: var(--space-lg); margin-top: var(--space-xl);">
                        <div class="d-flex justify-between align-center mb-3">
                            <h3>Próximas Citas</h3>
                            <button class="btn btn-primary btn-sm" onclick="loadAdminTab('appointments')">
                                Ver Todas
                            </button>
                        </div>
                        <div style="overflow-x: auto;">
                            ${loadUpcomingApps()}
                        </div>
                    </div>
                </div>
            `;
        }

        function loadSheetsTab(container) {
            const connectionStatus = sheetConfig.connected ? 
                `<span style="color: #0F9D58; font-weight: 600;">✓ CONECTADO</span>` : 
                `<span style="color: #DB4437; font-weight: 600;">✗ NO CONECTADO</span>`;
            
            const sheetsUrl = sheetConfig.connected ? 
                `https://docs.google.com/spreadsheets/d/${sheetConfig.sheetId}` : 
                '#';
            
            container.innerHTML = `
                <div class="container">
                    <div style="max-width: 800px; margin: 0 auto;">
                        <div style="background: var(--light); border: 1px solid var(--gray-border); border-radius: var(--radius-lg); padding: var(--space-xl);">
                            <div class="text-center mb-4">
                                <div style="width: 80px; height: 80px; background: ${sheetConfig.connected ? '#0F9D58' : '#666'}; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto var(--space-md);">
                                    <i class="fab fa-google" style="font-size: 2rem; color: white;"></i>
                                </div>
                                <h2>Google Sheets</h2>
                                <p style="color: var(--gray);">Estado: ${connectionStatus}</p>
                                <p style="color: var(--gray); font-size: 0.875rem;">
                                    Sheet ID: ${sheetConfig.sheetId}
                                </p>
                            </div>
                            
                            ${sheetConfig.connected ? `
                                <div style="background: #E8F5E9; border: 1px solid #C8E6C9; border-radius: var(--radius-md); padding: var(--space-lg); margin-bottom: var(--space-xl);">
                                    <div class="d-flex align-center gap-2 mb-2">
                                        <i class="fas fa-check-circle" style="color: #0F9D58;"></i>
                                        <h3 style="font-size: 1rem; margin: 0;">Conectado correctamente</h3>
                                    </div>
                                    <div style="font-size: 0.875rem; color: #2E7D32;">
                                        <p style="margin-bottom: var(--space-xs);"><strong>ID de Hoja:</strong> ${sheetConfig.sheetId}</p>
                                        <p style="margin-bottom: var(--space-xs);"><strong>Hojas:</strong> ${sheetConfig.sheetNames.SERVICES}, ${sheetConfig.sheetNames.CLIENTS}, ${sheetConfig.sheetNames.APPOINTMENTS}</p>
                                        <p><strong>Última sincronización:</strong> ${new Date().toLocaleTimeString()}</p>
                                    </div>
                                    <div class="d-flex gap-2 mt-3">
                                        <a href="${sheetsUrl}" target="_blank" class="btn btn-sheets" style="flex: 1;">
                                            <i class="fas fa-external-link-alt"></i>
                                            Abrir en Google Sheets
                                        </a>
                                        <button class="btn btn-primary" onclick="sincronizarDatos()" style="flex: 1;">
                                            <i class="fas fa-sync-alt"></i>
                                            Sincronizar Ahora
                                        </button>
                                    </div>
                                </div>
                            ` : `
                                <div style="background: #FFEBEE; border: 1px solid #FFCDD2; border-radius: var(--radius-md); padding: var(--space-lg); margin-bottom: var(--space-xl);">
                                    <div class="d-flex align-center gap-2 mb-2">
                                        <i class="fas fa-exclamation-triangle" style="color: #DB4437;"></i>
                                        <h3 style="font-size: 1rem; margin: 0;">No conectado a Google Sheets</h3>
                                    </div>
                                    <p style="color: #C62828; font-size: 0.875rem; margin-bottom: var(--space-md);">
                                        Los datos se están guardando localmente. Conecta con Google Sheets para acceder desde cualquier dispositivo.
                                    </p>
                                    <button class="btn btn-sheets" onclick="configurarGoogleSheets()" style="width: 100%;">
                                        <i class="fab fa-google"></i>
                                        Conectar con Google Sheets
                                    </button>
                                </div>
                            `}
                            
                            <div style="background: #E3F2FD; border: 1px solid #BBDEFB; border-radius: var(--radius-md); padding: var(--space-lg); margin-bottom: var(--space-xl);">
                                <h4 style="margin-bottom: var(--space-md); font-size: 1rem;">🔧 Solución de Problemas</h4>
                                <div style="font-size: 0.875rem;">
                                    <p style="margin-bottom: var(--space-sm);"><strong>Problema común:</strong> "Error conectando con Google Sheets"</p>
                                    <ul style="padding-left: var(--space-lg); color: #1565C0; margin-bottom: var(--space-md);">
                                        <li style="margin-bottom: var(--space-xs);">1. Asegúrate de que la hoja esté compartida como <strong>"Cualquier persona con el enlace puede editar"</strong></li>
                                        <li style="margin-bottom: var(--space-xs);">2. Verifica que las hojas se llamen exactamente: <strong>Servicios, Clientes, Citas</strong></li>
                                        <li style="margin-bottom: var(--space-xs);">3. Si usas file://, sube el archivo a un servidor web</li>
                                        <li>4. Prueba con otra API Key si es necesario</li>
                                    </ul>
                                    <div class="d-flex gap-2">
                                        <button class="btn btn-outline" onclick="probarConexion()" style="flex: 1;">
                                            <i class="fas fa-wifi"></i>
                                            Probar Conexión
                                        </button>
                                        <button class="btn btn-outline" onclick="usarDatosLocales()" style="flex: 1;">
                                            <i class="fas fa-database"></i>
                                            Usar Modo Local
                                        </button>
                                    </div>
                                </div>
                            </div>
                            
                            <div style="background: var(--gray-light); border-radius: var(--radius-md); padding: var(--space-lg);">
                                <h3 style="margin-bottom: var(--space-md);">Configuración Avanzada</h3>
                                <div class="d-flex gap-2">
                                    <button class="btn btn-outline" onclick="configurarGoogleSheets()" style="flex: 1;">
                                        <i class="fas fa-cog"></i>
                                        Cambiar Configuración
                                    </button>
                                    <button class="btn btn-outline" onclick="probarConexion()" style="flex: 1;">
                                        <i class="fas fa-wifi"></i>
                                        Probar Conexión
                                    </button>
                                    <button class="btn btn-outline" onclick="resetearConfiguracion()" style="flex: 1;">
                                        <i class="fas fa-redo"></i>
                                        Reiniciar
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }

        async function sincronizarDatos() {
            if (!sheetConfig.connected) {
                showToast('No estás conectado a Google Sheets', 'warning');
                return;
            }
            
            showToast('Sincronizando datos...', 'info');
            
            try {
                // Guardar todos los datos en Sheets
                await guardarServicios();
                await guardarClientes();
                await guardarCitas();
                
                showToast('✅ Datos sincronizados correctamente', 'success');
                
            } catch (error) {
                console.error('Error sincronizando:', error);
                showToast('❌ Error al sincronizar: ' + error.message, 'error');
            }
        }

        async function probarConexion() {
            if (!sheetConfig.sheetId) {
                showToast('Configura Google Sheets primero', 'warning');
                return;
            }
            
            showToast('Probando conexión...', 'info');
            
            try {
                const apiKey = sheetConfig.apiKey || GOOGLE_SHEETS_CONFIG.API_KEY;
                const url = `${GOOGLE_SHEETS_CONFIG.BASE_URL}/${sheetConfig.sheetId}?key=${apiKey}`;
                
                const response = await fetch(url);
                
                if (response.ok) {
                    const data = await response.json();
                    showToast(`✅ Conexión exitosa. Hoja: "${data.properties.title}"`, 'success');
                } else {
                    showToast(`❌ Error ${response.status}: ${response.statusText}`, 'error');
                }
                
            } catch (error) {
                showToast('❌ Error de conexión: ' + error.message, 'error');
            }
        }

        function resetearConfiguracion() {
            if (confirm('¿Resetear configuración de Google Sheets?\n\nSe perderá la conexión actual pero los datos locales se mantendrán.')) {
                sheetConfig = {
                    sheetId: GOOGLE_SHEETS_CONFIG.DEFAULT_SHEET_ID,
                    apiKey: GOOGLE_SHEETS_CONFIG.API_KEY,
                    sheetNames: GOOGLE_SHEETS_CONFIG.SHEET_NAMES,
                    connected: false
                };
                
                localStorage.setItem('nailstudio_sheet_config', JSON.stringify(sheetConfig));
                showToast('Configuración resetada. Usando modo local.', 'info');
                loadSheetsTab(document.getElementById('adminContent'));
            }
        }

        function exportarServicios() {
            const csv = convertirACSV(services, ['id', 'name', 'price', 'duration', 'category', 'description']);
            descargarCSV(csv, 'servicios_nails_luxe.csv');
        }

        function exportarClientes() {
            const csv = convertirACSV(clients, ['id', 'name', 'phone', 'email', 'notes']);
            descargarCSV(csv, 'clientes_nails_luxe.csv');
        }

        function exportarCitas() {
            const csv = convertirACSV(appointments, [
                'id', 'clientId', 'clientName', 'clientPhone', 'serviceId', 
                'serviceName', 'price', 'duration', 'date', 'time', 
                'status', 'notes', 'createdAt'
            ]);
            descargarCSV(csv, 'citas_nails_luxe.csv');
        }

        function convertirACSV(data, headers) {
            let csv = headers.join(',') + '\n';
            
            data.forEach(item => {
                const row = headers.map(header => {
                    const value = item[header] || '';
                    // Escapar comas y comillas
                    if (typeof value === 'string' && (value.includes(',') || value.includes('"'))) {
                        return '"' + value.replace(/"/g, '""') + '"';
                    }
                    return value;
                });
                csv += row.join(',') + '\n';
            });
            
            return csv;
        }

        function descargarCSV(content, filename) {
            const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            const url = URL.createObjectURL(blob);
            
            link.setAttribute('href', url);
            link.setAttribute('download', filename);
            link.style.visibility = 'hidden';
            
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            showToast(`✅ ${filename} descargado`, 'success');
        }

        function loadUpcomingApps() {
            const today = new Date().toISOString().split('T')[0];
            const upcoming = appointments
                .filter(a => a.date >= today && a.status !== 'cancelled')
                .sort((a, b) => new Date(a.date + ' ' + a.time) - new Date(b.date + ' ' + b.time))
                .slice(0, 10);
            
            if (upcoming.length === 0) {
                return '<p style="color: var(--gray); text-align: center; padding: var(--space-lg);">No hay citas próximas</p>';
            }
            
            let html = '<table class="data-table">';
            html += `
                <thead>
                    <tr>
                        <th>Cliente</th>
                        <th>Servicio</th>
                        <th>Fecha/Hora</th>
                        <th>Estado</th>
                    </tr>
                </thead>
                <tbody>
            `;
            
            upcoming.forEach(app => {
                const statusClass = `status-${app.status || 'pending'}`;
                html += `
                    <tr>
                        <td><strong>${app.clientName}</strong></td>
                        <td>${app.serviceName}</td>
                        <td>${formatDate(app.date)} ${app.time}</td>
                        <td><span class="status-badge ${statusClass}">${getStatusText(app.status)}</span></td>
                    </tr>
                `;
            });
            
            html += '</tbody></table>';
            return html;
        }

        function loadAdminAppointments(container) {
            container.innerHTML = `
                <div class="container">
                    <div class="d-flex justify-between align-center mb-4">
                        <div>
                            <h3>Gestión de Citas</h3>
                            <p style="color: var(--gray); font-size: 0.875rem; margin-top: 4px;">Administra todas las citas</p>
                        </div>
                        <div class="d-flex gap-2">
                            <select id="appointmentFilter" class="form-control" style="width: auto; font-size: 0.875rem;">
                                <option value="all">Todas</option>
                                <option value="today">Hoy</option>
                                <option value="pending">Pendientes</option>
                                <option value="confirmed">Confirmadas</option>
                                <option value="completed">Completadas</option>
                            </select>
                            <button class="btn btn-primary" onclick="showAppointmentModal()">
                                <i class="fas fa-plus"></i>
                                Nueva Cita
                            </button>
                        </div>
                    </div>
                    
                    <div style="background: var(--light); border: 1px solid var(--gray-border); border-radius: var(--radius-md); overflow: hidden;">
                        <div style="overflow-x: auto;">
                            ${loadAppointmentsTable('all')}
                        </div>
                    </div>
                </div>
            `;
            
            const filterSelect = document.getElementById('appointmentFilter');
            if (filterSelect) {
                filterSelect.addEventListener('change', function() {
                    const tableContainer = container.querySelector('.data-table').parentElement;
                    tableContainer.innerHTML = loadAppointmentsTable(this.value);
                });
            }
        }

        function loadAppointmentsTable(filter = 'all') {
            let filteredApps = [...appointments];
            const today = new Date().toISOString().split('T')[0];
            
            switch(filter) {
                case 'today':
                    filteredApps = appointments.filter(a => a.date === today);
                    break;
                case 'pending':
                    filteredApps = appointments.filter(a => a.status === 'pending');
                    break;
                case 'confirmed':
                    filteredApps = appointments.filter(a => a.status === 'confirmed');
                    break;
                case 'completed':
                    filteredApps = appointments.filter(a => a.status === 'completed');
                    break;
            }
            
            if (filteredApps.length === 0) {
                return '<p style="color: var(--gray); text-align: center; padding: var(--space-xl);">No hay citas con el filtro seleccionado</p>';
            }
            
            let html = '<table class="data-table">';
            html += `
                <thead>
                    <tr>
                        <th>Cliente</th>
                        <th>Servicio</th>
                        <th>Fecha/Hora</th>
                        <th>Precio</th>
                        <th>Estado</th>
                        <th>Acciones</th>
                    </tr>
                </thead>
                <tbody>
            `;
            
            filteredApps.sort((a, b) => new Date(b.date + ' ' + b.time) - new Date(a.date + ' ' + b.time))
                .forEach(app => {
                const statusClass = `status-${app.status || 'pending'}`;
                html += `
                    <tr>
                        <td>
                            <strong>${app.clientName}</strong><br>
                            <small style="color: var(--gray); font-size: 0.75rem;">${app.clientPhone}</small>
                        </td>
                        <td>${app.serviceName}</td>
                        <td>${formatDate(app.date)}<br><small>${app.time}</small></td>
                        <td>$${app.price}</td>
                        <td><span class="status-badge ${statusClass}">${getStatusText(app.status)}</span></td>
                        <td>
                            <div class="action-buttons">
                                <button class="action-btn edit" onclick="editAppointment(${app.id})">
                                    <i class="fas fa-edit"></i>
                                </button>
                                <button class="action-btn delete" onclick="deleteAppointment(${app.id})">
                                    <i class="fas fa-trash"></i>
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            });
            
            html += '</tbody></table>';
            return html;
        }

        function loadAdminClients(container) {
            container.innerHTML = `
                <div class="container">
                    <div class="d-flex justify-between align-center mb-4">
                        <div>
                            <h3>Clientes Registrados</h3>
                            <p style="color: var(--gray); font-size: 0.875rem; margin-top: 4px;">Gestiona la información de clientes</p>
                        </div>
                        <button class="btn btn-primary" onclick="showClientModal()">
                            <i class="fas fa-plus"></i>
                            Nuevo Cliente
                        </button>
                    </div>
                    
                    <div style="background: var(--light); border: 1px solid var(--gray-border); border-radius: var(--radius-md); overflow: hidden;">
                        <div style="overflow-x: auto;">
                            ${loadClientsTable()}
                        </div>
                    </div>
                </div>
            `;
        }

        function loadClientsTable() {
            if (clients.length === 0) {
                return '<p style="color: var(--gray); text-align: center; padding: var(--space-xl);">No hay clientes registrados</p>';
            }
            
            let html = '<table class="data-table">';
            html += `
                <thead>
                    <tr>
                        <th>Nombre</th>
                        <th>Contacto</th>
                        <th>Citas</th>
                        <th>Total Gastado</th>
                        <th>Acciones</th>
                    </tr>
                </thead>
                <tbody>
            `;
            
            clients.forEach(client => {
                const clientApps = appointments.filter(a => a.clientPhone === client.phone);
                const totalSpent = clientApps.reduce((sum, a) => sum + a.price, 0);
                
                html += `
                    <tr>
                        <td>
                            <strong>${client.name}</strong><br>
                            <small style="color: var(--gray); font-size: 0.75rem;">${client.email || 'Sin email'}</small>
                        </td>
                        <td>${client.phone}</td>
                        <td>${clientApps.length}</td>
                        <td>$${totalSpent}</td>
                        <td>
                            <div class="action-buttons">
                                <button class="action-btn edit" onclick="editClient(${client.id})">
                                    <i class="fas fa-edit"></i>
                                </button>
                                <button class="action-btn delete" onclick="deleteClient(${client.id})">
                                    <i class="fas fa-trash"></i>
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            });
            
            html += '</tbody></table>';
            return html;
        }

        function loadAdminServices(container) {
            container.innerHTML = `
                <div class="container">
                    <div class="d-flex justify-between align-center mb-4">
                        <div>
                            <h3>Servicios</h3>
                            <p style="color: var(--gray); font-size: 0.875rem; margin-top: 4px;">Administra los servicios ofrecidos</p>
                        </div>
                        <button class="btn btn-primary" onclick="showServiceModal()">
                            <i class="fas fa-plus"></i>
                            Nuevo Servicio
                        </button>
                    </div>
                    
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: var(--space-md);">
                        ${services.map(service => `
                            <div style="background: var(--light); border: 1px solid var(--gray-border); border-radius: var(--radius-md); padding: var(--space-lg);">
                                <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: var(--space-sm);">
                                    <div>
                                        <strong style="font-size: 1rem;">${service.name}</strong><br>
                                        <small style="color: var(--gray); font-size: 0.75rem;">${service.category}</small>
                                    </div>
                                    <div style="color: var(--primary); font-weight: 600; font-size: 1.25rem;">$${service.price}</div>
                                </div>
                                <div style="color: var(--gray); font-size: 0.875rem; margin-bottom: var(--space-md);">${service.duration} minutos</div>
                                ${service.description ? `<div style="color: var(--gray); font-size: 0.75rem; margin-bottom: var(--space-md); border-top: 1px solid var(--gray-border); padding-top: var(--space-sm);">${service.description}</div>` : ''}
                                <div style="display: flex; gap: var(--space-xs);">
                                    <button class="btn btn-secondary btn-sm" style="flex: 1;" onclick="editService(${service.id})">Editar</button>
                                    <button class="btn btn-primary btn-sm" style="flex: 1;" onclick="deleteService(${service.id})">Eliminar</button>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }

        // ===== CRUD DE SERVICIOS =====
        function showServiceModal(serviceId = null) {
            const modal = document.getElementById('serviceModal');
            const title = document.getElementById('serviceModalTitle');
            const form = document.getElementById('serviceForm');
            
            form.reset();
            
            if (serviceId) {
                title.textContent = 'Editar Servicio';
                editingService = services.find(s => s.id === serviceId);
                if (editingService) {
                    document.getElementById('serviceId').value = editingService.id;
                    document.getElementById('serviceName').value = editingService.name;
                    document.getElementById('servicePrice').value = editingService.price;
                    document.getElementById('serviceDuration').value = editingService.duration;
                    document.getElementById('serviceCategory').value = editingService.category;
                    document.getElementById('serviceDescription').value = editingService.description || '';
                }
            } else {
                title.textContent = 'Nuevo Servicio';
                editingService = null;
                document.getElementById('serviceId').value = '';
            }
            
            modal.classList.add('active');
        }

        async function saveService() {
            const serviceData = {
                id: editingService ? editingService.id : Date.now(),
                name: document.getElementById('serviceName').value,
                price: parseFloat(document.getElementById('servicePrice').value),
                duration: parseInt(document.getElementById('serviceDuration').value),
                category: document.getElementById('serviceCategory').value,
                description: document.getElementById('serviceDescription').value
            };
            
            if (editingService) {
                const index = services.findIndex(s => s.id === editingService.id);
                if (index !== -1) {
                    services[index] = serviceData;
                }
            } else {
                services.push(serviceData);
            }
            
            await guardarServicios();
            loadServices();
            loadAdminTab('services');
            closeModal('serviceModal');
            
            showToast(`✅ Servicio ${editingService ? 'actualizado' : 'creado'}`, 'success');
            editingService = null;
        }

        function editService(serviceId) {
            showServiceModal(serviceId);
        }

        async function deleteService(serviceId) {
            if (!confirm('¿Eliminar este servicio?')) return;
            
            const serviceApps = appointments.filter(a => a.serviceId === serviceId);
            if (serviceApps.length > 0) {
                showToast('No se puede eliminar, tiene citas asociadas', 'error');
                return;
            }
            
            services = services.filter(s => s.id !== serviceId);
            await guardarServicios();
            loadServices();
            loadAdminTab('services');
            showToast('✅ Servicio eliminado', 'success');
        }

        // ===== CRUD DE CITAS =====
        function showAppointmentModal(appointmentId = null) {
            const modal = document.getElementById('appointmentModal');
            const title = document.getElementById('appointmentModalTitle');
            const form = document.getElementById('appointmentForm');
            
            form.reset();
            
            // Cargar clientes
            const clientSelect = document.getElementById('appointmentClient');
            clientSelect.innerHTML = '<option value="">Seleccionar cliente</option>';
            clients.forEach(client => {
                const option = document.createElement('option');
                option.value = client.id;
                option.textContent = `${client.name} (${client.phone})`;
                clientSelect.appendChild(option);
            });
            
            // Cargar servicios
            const serviceSelect = document.getElementById('appointmentService');
            serviceSelect.innerHTML = '<option value="">Seleccionar servicio</option>';
            services.forEach(service => {
                const option = document.createElement('option');
                option.value = service.id;
                option.textContent = `${service.name} - $${service.price}`;
                serviceSelect.appendChild(option);
            });
            
            // Generar horas
            const timeSelect = document.getElementById('appointmentTimeAdmin');
            timeSelect.innerHTML = '<option value="">Seleccionar hora</option>';
            for (let hour = 9; hour <= 19; hour++) {
                const time = `${hour}:00`;
                const option = document.createElement('option');
                option.value = time;
                option.textContent = time;
                timeSelect.appendChild(option);
            }
            
            if (appointmentId) {
                title.textContent = 'Editar Cita';
                editingAppointment = appointments.find(a => a.id === appointmentId);
                if (editingAppointment) {
                    document.getElementById('appointmentId').value = editingAppointment.id;
                    document.getElementById('appointmentClient').value = editingAppointment.clientId || '';
                    document.getElementById('appointmentService').value = editingAppointment.serviceId;
                    document.getElementById('appointmentDateAdmin').value = editingAppointment.date;
                    document.getElementById('appointmentTimeAdmin').value = editingAppointment.time;
                    document.getElementById('appointmentStatus').value = editingAppointment.status || 'pending';
                    document.getElementById('appointmentNotes').value = editingAppointment.notes || '';
                }
            } else {
                title.textContent = 'Nueva Cita';
                editingAppointment = null;
                document.getElementById('appointmentId').value = '';
                document.getElementById('appointmentDateAdmin').value = new Date().toISOString().split('T')[0];
                document.getElementById('appointmentStatus').value = 'pending';
            }
            
            modal.classList.add('active');
        }

        async function saveAppointment() {
            const clientId = parseInt(document.getElementById('appointmentClient').value);
            const client = clients.find(c => c.id === clientId);
            
            const serviceId = parseInt(document.getElementById('appointmentService').value);
            const service = services.find(s => s.id === serviceId);
            
            if (!client || !service) {
                showToast('Selecciona cliente y servicio válidos', 'error');
                return;
            }
            
            const appointmentData = {
                id: editingAppointment ? editingAppointment.id : Date.now(),
                clientId: client.id,
                clientName: client.name,
                clientPhone: client.phone,
                serviceId: service.id,
                serviceName: service.name,
                price: service.price,
                duration: service.duration,
                date: document.getElementById('appointmentDateAdmin').value,
                time: document.getElementById('appointmentTimeAdmin').value,
                status: document.getElementById('appointmentStatus').value,
                notes: document.getElementById('appointmentNotes').value,
                createdAt: editingAppointment ? editingAppointment.createdAt : new Date().toISOString()
            };
            
            const conflictingApp = appointments.find(a => 
                a.id !== appointmentData.id &&
                a.date === appointmentData.date && 
                a.time === appointmentData.time &&
                a.status !== 'cancelled'
            );
            
            if (conflictingApp) {
                showToast('Ya existe una cita en este horario', 'error');
                return;
            }
            
            if (editingAppointment) {
                const index = appointments.findIndex(a => a.id === editingAppointment.id);
                if (index !== -1) {
                    appointments[index] = appointmentData;
                }
            } else {
                appointments.push(appointmentData);
            }
            
            await guardarCitas();
            loadAdminTab('appointments');
            loadAdminDashboard(document.getElementById('adminContent'));
            closeModal('appointmentModal');
            
            showToast(`✅ Cita ${editingAppointment ? 'actualizada' : 'creada'}`, 'success');
            editingAppointment = null;
        }

        function editAppointment(appointmentId) {
            showAppointmentModal(appointmentId);
        }

        async function deleteAppointment(appointmentId) {
            if (!confirm('¿Eliminar esta cita?')) return;
            
            appointments = appointments.filter(a => a.id !== appointmentId);
            await guardarCitas();
            loadAdminTab('appointments');
            loadAdminDashboard(document.getElementById('adminContent'));
            showToast('✅ Cita eliminada', 'success');
        }

        // ===== CRUD DE CLIENTES =====
        function showClientModal(clientId = null) {
            const modal = document.getElementById('clientModal');
            const title = document.getElementById('clientModalTitle');
            const form = document.getElementById('clientForm');
            
            form.reset();
            
            if (clientId) {
                title.textContent = 'Editar Cliente';
                editingClient = clients.find(c => c.id === clientId);
                if (editingClient) {
                    document.getElementById('clientId').value = editingClient.id;
                    document.getElementById('clientNameAdmin').value = editingClient.name;
                    document.getElementById('clientPhoneAdmin').value = editingClient.phone;
                    document.getElementById('clientEmailAdmin').value = editingClient.email || '';
                    document.getElementById('clientNotes').value = editingClient.notes || '';
                }
            } else {
                title.textContent = 'Nuevo Cliente';
                editingClient = null;
                document.getElementById('clientId').value = '';
            }
            
            modal.classList.add('active');
        }

        async function saveClient() {
            const clientData = {
                id: editingClient ? editingClient.id : Date.now(),
                name: document.getElementById('clientNameAdmin').value,
                phone: document.getElementById('clientPhoneAdmin').value,
                email: document.getElementById('clientEmailAdmin').value,
                notes: document.getElementById('clientNotes').value
            };
            
            if (editingClient) {
                const index = clients.findIndex(c => c.id === editingClient.id);
                if (index !== -1) {
                    clients[index] = clientData;
                }
            } else {
                clients.push(clientData);
            }
            
            await guardarClientes();
            loadAdminTab('clients');
            closeModal('clientModal');
            
            showToast(`✅ Cliente ${editingClient ? 'actualizado' : 'creado'}`, 'success');
            editingClient = null;
        }

        function editClient(clientId) {
            showClientModal(clientId);
        }

        async function deleteClient(clientId) {
            if (!confirm('¿Eliminar este cliente y todas sus citas?')) return;
            
            const clientApps = appointments.filter(a => a.clientId === clientId);
            if (clientApps.length > 0 && !confirm(`Este cliente tiene ${clientApps.length} citas. ¿Eliminar también todas sus citas?`)) {
                return;
            }
            
            clients = clients.filter(c => c.id !== clientId);
            appointments = appointments.filter(a => a.clientId !== clientId);
            
            await guardarClientes();
            await guardarCitas();
            loadAdminTab('clients');
            loadAdminTab('appointments');
            loadAdminDashboard(document.getElementById('adminContent'));
            showToast('✅ Cliente eliminado', 'success');
        }

        // ===== FUNCIONES AUXILIARES =====
        function formatDate(dateString) {
            const [year, month, day] = dateString.split('-');
            const date = new Date(year, month - 1, day);
            return date.toLocaleDateString('es-ES', {
                day: 'numeric',
                month: 'short'
            });
        }

        function getStatusText(status) {
            const statusMap = {
                'pending': 'Pendiente',
                'confirmed': 'Confirmada',
                'completed': 'Completada',
                'cancelled': 'Cancelada'
            };
            return statusMap[status] || 'Pendiente';
        }
