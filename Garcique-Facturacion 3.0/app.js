const $ = id => document.getElementById(id);

let invoices = JSON.parse(localStorage.getItem("garcique_invoices") || "[]");
let budgets = JSON.parse(localStorage.getItem("garcique_budgets") || "[]");
let clients = JSON.parse(localStorage.getItem("garcique_clients") || "[]");

function money(value) {
    return Number(value || 0).toLocaleString("es-ES", {
        style: "currency",
        currency: "EUR"
    });
}

function today() {
    const date = new Date();
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
}

function nextNumber() {
    const year = new Date().getFullYear();

    const numbers = invoices
        .filter(i => i.number && i.number.startsWith(year + "-"))
        .map(i => Number(i.number.split("-")[1]) || 0);

    return `${year}-${String(Math.max(0, ...numbers) + 1).padStart(3, "0")}`;
}

function nextBudgetNumber() {
    const year = new Date().getFullYear();

    const numbers = budgets
        .filter(b => b.number && b.number.startsWith(`PRES-${year}-`))
        .map(b => Number(b.number.split("-")[2]) || 0);

    return `PRES-${year}-${String(Math.max(0, ...numbers) + 1).padStart(3, "0")}`;
}

function showPage(page) {
    document.querySelectorAll(".page").forEach(p => {
        p.classList.add("hidden");
    });

    $(page).classList.remove("hidden");

    document.querySelectorAll(".nav").forEach(n => {
        n.classList.remove("active");
    });

    const titles = {
        dashboard: "Dashboard",
        new: "Nueva factura",
        invoices: "Facturas",
        budgets: "Presupuestos",
        "new-budget": "Nuevo presupuesto",
        clients: "Clientes",
        settings: "Configuración"
    };

    $("page-title").textContent = titles[page] || "Garcique";

    const nav = document.querySelector(`[data-page="${page}"]`);
    if (nav) nav.classList.add("active");

    if (page === "dashboard") renderDashboard();
    if (page === "invoices") renderInvoices();
    if (page === "budgets") renderBudgets();
    if (page === "clients") renderClients();
}

document.querySelectorAll(".nav").forEach(button => {
    button.addEventListener("click", () => {
        showPage(button.dataset.page);
    });
});

// --------------------------------
// CONCEPTOS DE FACTURAS
// --------------------------------

function addItem() {
    addConceptRow("items", calculate);
}

function addBudgetItem() {
    addConceptRow("budget-items", calculateBudget);
}

function addConceptRow(containerId, calculationFunction) {
    const row = document.createElement("tr");

    row.innerHTML = `
        <td><input class="description" placeholder="Descripción" required></td>
        <td><input class="quantity" type="number" min="0.01" step="0.01" value="1"></td>
        <td><input class="price" type="number" min="0" step="0.01" value="0"></td>
        <td>
            <select class="vat">
                <option value="21">21%</option>
                <option value="10">10%</option>
                <option value="4">4%</option>
                <option value="0">0%</option>
            </select>
        </td>
        <td><button type="button" class="remove">×</button></td>
    `;

    $(containerId).appendChild(row);

    row.querySelectorAll("input, select").forEach(input => {
        input.addEventListener("input", calculationFunction);
        input.addEventListener("change", calculationFunction);
    });

    row.querySelector(".remove").addEventListener("click", () => {
        row.remove();
        calculationFunction();
    });

    calculationFunction();
}

function calculateContainer(containerId, subtotalId, taxId, totalId) {
    let subtotal = 0;
    let tax = 0;

    document.querySelectorAll(`#${containerId} tr`).forEach(row => {
        const quantity = Number(row.querySelector(".quantity").value) || 0;
        const price = Number(row.querySelector(".price").value) || 0;
        const vat = Number(row.querySelector(".vat").value) || 0;

        const base = quantity * price;

        subtotal += base;
        tax += base * vat / 100;
    });

    $(subtotalId).textContent = money(subtotal);
    $(taxId).textContent = money(tax);
    $(totalId).textContent = money(subtotal + tax);

    return {
        subtotal,
        tax,
        total: subtotal + tax
    };
}

function calculate() {
    return calculateContainer(
        "items",
        "subtotal",
        "tax",
        "grand-total"
    );
}

function calculateBudget() {
    return calculateContainer(
        "budget-items",
        "budget-subtotal",
        "budget-tax",
        "budget-grand-total"
    );
}

function readItems(containerId) {
    return [...document.querySelectorAll(`#${containerId} tr`)].map(row => ({
        description: row.querySelector(".description").value.trim(),
        quantity: Number(row.querySelector(".quantity").value),
        price: Number(row.querySelector(".price").value),
        vat: Number(row.querySelector(".vat").value)
    }));
}

function validItems(items) {
    return items.length > 0 && items.every(item =>
        item.description &&
        Number.isFinite(item.quantity) &&
        item.quantity > 0 &&
        Number.isFinite(item.price) &&
        item.price >= 0
    );
}

// --------------------------------
// NUEVA FACTURA
// --------------------------------

function prepareNewInvoice() {
    $("invoice-form").reset();
    $("number").value = nextNumber();
    $("date").value = today();
    $("items").innerHTML = "";

    addItem();
    showPage("new");
}

$("invoice-form").addEventListener("submit", event => {
    event.preventDefault();

    const items = readItems("items");

    if (!validItems(items)) {
        alert("Revisa los conceptos y sus cantidades.");
        return;
    }

    const totals = calculate();

    const invoice = {
        number: $("number").value.trim(),
        date: $("date").value,
        customer: $("customer").value.trim(),
        nif: $("nif").value.trim(),
        address: $("address").value.trim(),
        email: $("email").value.trim(),
        items,
        ...totals
    };

    if (!invoice.number) {
        alert("Introduce un número de factura.");
        return;
    }

    if (invoices.some(i => i.number === invoice.number)) {
        alert("Ese número de factura ya existe.");
        return;
    }

    invoices.push(invoice);
    registerClient(invoice);
    saveData();

    alert("Factura guardada correctamente.");
    printDocument(invoice, "FACTURA");
    showPage("dashboard");
});

// --------------------------------
// NUEVO PRESUPUESTO
// --------------------------------

function prepareNewBudget() {
    $("budget-form").reset();
    $("budget-number").value = nextBudgetNumber();
    $("budget-date").value = today();
    $("budget-items").innerHTML = "";

    addBudgetItem();
    showPage("new-budget");
}

$("budget-form").addEventListener("submit", event => {
    event.preventDefault();

    const items = readItems("budget-items");

    if (!validItems(items)) {
        alert("Revisa los conceptos y sus cantidades.");
        return;
    }

    const totals = calculateBudget();

    const budget = {
        number: $("budget-number").value.trim(),
        date: $("budget-date").value,
        customer: $("budget-customer").value.trim(),
        nif: $("budget-nif").value.trim(),
        address: $("budget-address").value.trim(),
        email: $("budget-email").value.trim(),
        items,
        ...totals
    };

    if (!budget.number) {
        alert("Introduce un número de presupuesto.");
        return;
    }

    if (budgets.some(b => b.number === budget.number)) {
        alert("Ese número de presupuesto ya existe.");
        return;
    }

    budgets.push(budget);
    registerClient(budget);
    saveData();

    alert("Presupuesto guardado correctamente.");
    printDocument(budget, "PRESUPUESTO");
    showPage("budgets");
});
// --------------------------------
// NUEVO PRESUPUESTO
// --------------------------------

function prepareNewBudget() {
    $("budget-form").reset();
    $("budget-number").value = nextBudgetNumber();
    $("budget-date").value = today();
    $("budget-items").innerHTML = "";

    addBudgetItem();
    showPage("new-budget");
}

$("budget-form").addEventListener("submit", event => {
    event.preventDefault();

    const items = readItems("budget-items");

    if (!validItems(items)) {
        alert("Revisa los conceptos y sus cantidades.");
        return;
    }

    const totals = calculateBudget();

    const budget = {
        number: $("budget-number").value.trim(),
        date: $("budget-date").value,
        customer: $("budget-customer").value.trim(),
        nif: $("budget-nif").value.trim(),
        address: $("budget-address").value.trim(),
        email: $("budget-email").value.trim(),
        items,
        ...totals
    };

    if (!budget.number) {
        alert("Introduce un número de presupuesto.");
        return;
    }

    if (budgets.some(b => b.number === budget.number)) {
        alert("Ese número de presupuesto ya existe.");
        return;
    }

    budgets.push(budget);
    registerClient(budget);
    saveData();

    alert("Presupuesto guardado correctamente.");
    printDocument(budget, "PRESUPUESTO");
    showPage("budgets");
});

// --------------------------------
// CLIENTES Y ALMACENAMIENTO
// --------------------------------

function registerClient(documentData) {
    const existing = clients.some(c =>
        documentData.nif
            ? c.nif === documentData.nif
            : c.name.toLowerCase() === documentData.customer.toLowerCase()
    );

    if (!existing) {
        clients.push({
            name: documentData.customer,
            nif: documentData.nif,
            address: documentData.address,
            email: documentData.email
        });
    }
}

function saveData() {
    localStorage.setItem("garcique_invoices", JSON.stringify(invoices));
    localStorage.setItem("garcique_budgets", JSON.stringify(budgets));
    localStorage.setItem("garcique_clients", JSON.stringify(clients));
}

// --------------------------------
// DASHBOARD
// --------------------------------

function renderDashboard() {
    $("total-sales").textContent = money(
        invoices.reduce((sum, i) => sum + Number(i.total || 0), 0)
    );

    $("invoice-count").textContent = invoices.length;
    $("client-count").textContent = clients.length;

    const recent = [...invoices].reverse().slice(0, 5);

    $("recent-invoices").innerHTML = recent.length
        ? recent.map(invoiceRow).join("")
        : "<p>No hay facturas todavía.</p>";
}

// --------------------------------
// FACTURAS
// --------------------------------

function invoiceRow(invoice) {
    return `
        <div class="invoice-row">
            <div>
                <strong>${escapeHTML(invoice.number)}</strong>
                <p>${escapeHTML(invoice.customer)} · ${escapeHTML(invoice.date)}</p>
            </div>
            <strong>${money(invoice.total)}</strong>
            <button onclick="openInvoice('${encodeURIComponent(invoice.number)}')">
                Ver factura
            </button>
        </div>
    `;
}

function renderInvoices() {
    $("all-invoices").innerHTML = invoices.length
        ? [...invoices].reverse().map(invoiceRow).join("")
        : "<p>No hay facturas registradas.</p>";
}

function openInvoice(number) {
    const invoice = invoices.find(i =>
        i.number === decodeURIComponent(number)
    );

    if (invoice) printDocument(invoice, "FACTURA");
}

// --------------------------------
// PRESUPUESTOS
// --------------------------------

function budgetRow(budget) {
    return `
        <div class="invoice-row">
            <div>
                <strong>${escapeHTML(budget.number)}</strong>
                <p>${escapeHTML(budget.customer)} · ${escapeHTML(budget.date)}</p>
            </div>
            <strong>${money(budget.total)}</strong>
            <button onclick="openBudget('${encodeURIComponent(budget.number)}')">
                Ver presupuesto
            </button>
        </div>
    `;
}

function renderBudgets() {
    $("all-budgets").innerHTML = budgets.length
        ? [...budgets].reverse().map(budgetRow).join("")
        : "<p>No hay presupuestos registrados todavía.</p>";
}

function openBudget(number) {
    const budget = budgets.find(b =>
        b.number === decodeURIComponent(number)
    );

    if (budget) printDocument(budget, "PRESUPUESTO");
}

// --------------------------------
// CLIENTES
// --------------------------------

function renderClients() {
    $("all-clients").innerHTML = clients.length
        ? clients.map(c => `
            <div class="invoice-row">
                <div>
                    <strong>${escapeHTML(c.name)}</strong>
                    <p>${escapeHTML(c.nif || "Sin NIF")} · ${escapeHTML(c.email || "")}</p>
                </div>
            </div>
        `).join("")
        : "<p>No hay clientes registrados.</p>";
}

// --------------------------------
// SEGURIDAD DE TEXTO
// --------------------------------

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}
// --------------------------------
// IMPRESIÓN DE FACTURAS Y PRESUPUESTOS
// --------------------------------

function printDocument(documentData, documentType) {
    const isBudget = documentType === "PRESUPUESTO";

    const company = {
        name: $("company-name").value || "Garcique C.B.",
        nif: $("company-nif").value || "",
        address: $("company-address").value || ""
    };

    const rows = documentData.items.map(item => {
        const base = item.quantity * item.price;
        const total = base + (base * item.vat / 100);

        return `
            <tr>
                <td>${escapeHTML(item.description)}</td>
                <td>${item.quantity}</td>
                <td>${money(item.price)}</td>
                <td>${item.vat}%</td>
                <td>${money(total)}</td>
            </tr>
        `;
    }).join("");

    const html = `
        <!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <title>${documentType} ${escapeHTML(documentData.number)}</title>
            <style>
                body {
                    font-family: Arial, sans-serif;
                    color: #202432;
                    padding: 40px;
                    max-width: 900px;
                    margin: auto;
                }

                h1 {
                    margin-bottom: 5px;
                }

                .company-details {
                    margin-bottom: 35px;
                    color: #555;
                }

                .details {
                    display: flex;
                    justify-content: space-between;
                    gap: 30px;
                    margin-bottom: 35px;
                }

                table {
                    width: 100%;
                    border-collapse: collapse;
                    margin-top: 20px;
                }

                th, td {
                    padding: 12px;
                    border-bottom: 1px solid #ddd;
                    text-align: left;
                }

                th {
                    background: #f3f4f6;
                }

                .totals {
                    margin-top: 30px;
                    text-align: right;
                }

                .total {
                    font-size: 22px;
                    font-weight: bold;
                }

                .notice {
                    margin-top: 40px;
                    padding: 15px;
                    background: #f3f4f6;
                }

                @media print {
                    body {
                        padding: 0;
                    }
                }
            </style>
        </head>
        <body>
            <h1>${escapeHTML(company.name)}</h1>

            <div class="company-details">
                <p>${escapeHTML(company.address)}</p>
                <p>NIF/CIF: ${escapeHTML(company.nif)}</p>
            </div>

            <div class="details">
                <div>
                    <h2>${documentType}</h2>
                    <p><strong>Número:</strong> ${escapeHTML(documentData.number)}</p>
                    <p><strong>Fecha:</strong> ${escapeHTML(documentData.date)}</p>
                </div>

                <div>
                    <h3>Cliente</h3>
                    <p>${escapeHTML(documentData.customer)}</p>
                    <p>${escapeHTML(documentData.nif)}</p>
                    <p>${escapeHTML(documentData.address)}</p>
                    <p>${escapeHTML(documentData.email)}</p>
                </div>
            </div>

            <table>
                <thead>
                    <tr>
                        <th>Concepto</th>
                        <th>Cantidad</th>
                        <th>Precio</th>
                        <th>IVA</th>
                        <th>Importe</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>

            <div class="totals">
                <p>Base imponible: ${money(documentData.subtotal)}</p>
                <p>IVA: ${money(documentData.tax)}</p>
                <p class="total">TOTAL: ${money(documentData.total)}</p>
            </div>

            ${isBudget ? `
                <div class="notice">
                    Este documento es un presupuesto y no constituye una factura.
                    Los importes y condiciones deberán ser aceptados por el cliente.
                </div>
            ` : ""}
        </body>
        </html>
    `;

    const win = window.open("", "_blank");

    if (!win) {
        alert("Permite las ventanas emergentes para imprimir el documento.");
        return;
    }

    win.document.write(html);
    win.document.close();

    win.onload = () => {
        win.focus();
        win.print();
    };
}

// --------------------------------
// CONFIGURACIÓN
// --------------------------------

function saveSettings() {
    localStorage.setItem("company_name", $("company-name").value);
    localStorage.setItem("company_nif", $("company-nif").value);
    localStorage.setItem("company_address", $("company-address").value);

    alert("Configuración guardada.");
}

function loadSettings() {
    $("company-name").value =
        localStorage.getItem("company_name") || "Garcique C.B.";

    $("company-nif").value =
        localStorage.getItem("company_nif") || "";

    $("company-address").value =
        localStorage.getItem("company-address") || "";
}

// --------------------------------
// COPIAS DE SEGURIDAD JSON
// --------------------------------

function setupBackupTools() {
    const settingsPanel = document.querySelector("#settings .panel");

    if (!settingsPanel || $("backup-section")) return;

    const section = document.createElement("div");
    section.id = "backup-section";
    section.style.marginTop = "30px";
    section.style.paddingTop = "24px";
    section.style.borderTop = "1px solid #e5e7eb";

    section.innerHTML = `
        <h3>Copias de seguridad</h3>

        <p style="color:#687386; margin-bottom:16px; line-height:1.5;">
            Guarda una copia de tus facturas, presupuestos, clientes y configuración
            en un archivo JSON. Puedes utilizarlo para trasladar los datos a otro ordenador.
        </p>

        <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button type="button" class="primary" id="export-backup">
                Exportar copia JSON
            </button>

            <button type="button" class="secondary" id="import-backup">
                Importar copia JSON
            </button>
        </div>

        <input
            type="file"
            id="backup-file"
            accept=".json,application/json"
            hidden
        >

        <p style="color:#8a93a3; font-size:12px; margin-top:12px; line-height:1.5;">
            Atención: al importar una copia se sustituirán los datos actuales.
        </p>
    `;

    settingsPanel.appendChild(section);

    $("export-backup").addEventListener("click", exportBackup);

    $("import-backup").addEventListener("click", () => {
        $("backup-file").click();
    });

    $("backup-file").addEventListener("change", importBackup);
}

function exportBackup() {
    const backup = {
        app: "Garcique Facturación",
        version: 1,
        exportedAt: new Date().toISOString(),

        data: {
            invoices,
            budgets,
            clients,

            settings: {
                company_name: $("company-name").value,
                company_nif: $("company-nif").value,
                company_address: $("company-address").value
            }
        }
    };

    const json = JSON.stringify(backup, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = `garcique-backup-${today()}.json`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);

    alert("Copia de seguridad exportada correctamente.");
}

function importBackup(event) {
    const file = event.target.files[0];

    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {
        try {
            const backup = JSON.parse(reader.result);

            const validBackup =
                backup &&
                backup.app === "Garcique Facturación" &&
                backup.version === 1 &&
                backup.data &&
                Array.isArray(backup.data.invoices) &&
                Array.isArray(backup.data.budgets) &&
                Array.isArray(backup.data.clients) &&
                backup.data.settings &&
                typeof backup.data.settings === "object";

            if (!validBackup) {
                alert("El archivo JSON no es una copia válida de Garcique Facturación.");
                return;
            }

            const confirmed = confirm(
                "¿Quieres restaurar esta copia de seguridad?\n\n" +
                "Se sustituirán las facturas, presupuestos, clientes y configuración actuales."
            );

            if (!confirmed) return;

            localStorage.setItem(
                "garcique_invoices",
                JSON.stringify(backup.data.invoices)
            );

            localStorage.setItem(
                "garcique_budgets",
                JSON.stringify(backup.data.budgets)
            );

            localStorage.setItem(
                "garcique_clients",
                JSON.stringify(backup.data.clients)
            );

            localStorage.setItem(
                "company_name",
                backup.data.settings.company_name || "Garcique C.B."
            );

            localStorage.setItem(
                "company_nif",
                backup.data.settings.company_nif || ""
            );

            localStorage.setItem(
                "company_address",
                backup.data.settings.company_address || ""
            );

            alert("Copia restaurada correctamente. La aplicación se va a recargar.");

            location.reload();

        } catch (error) {
            alert("No se ha podido leer el archivo JSON.");
            console.error("Error al importar la copia:", error);
        } finally {
            event.target.value = "";
        }
    };

    reader.onerror = () => {
        alert("No se ha podido abrir el archivo seleccionado.");
        event.target.value = "";
    };

    reader.readAsText(file);
}

// --------------------------------
// INICIO DE LA APLICACIÓN
// --------------------------------

$("date").value = today();
$("number").value = nextNumber();

loadSettings();
setupBackupTools();
addItem();
renderDashboard();