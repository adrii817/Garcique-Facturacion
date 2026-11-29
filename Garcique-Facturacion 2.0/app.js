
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
// IMPRESIÓN DE DOCUMENTOS
// --------------------------------

function printDocument(documentData, documentType) {
    const company = {
        name: localStorage.getItem("company_name") || "Garcique C.B.",
        nif: localStorage.getItem("company_nif") || "",
        address: localStorage.getItem("company_address") || ""
    };

    const rows = documentData.items.map(item => `
        <tr>
            <td>${escapeHTML(item.description)}</td>
            <td>${item.quantity}</td>
            <td>${money(item.price)}</td>
            <td>${item.vat}%</td>
            <td>${money(item.quantity * item.price)}</td>
        </tr>
    `).join("");

    const isBudget = documentType === "PRESUPUESTO";

    const html = `
        <!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${documentType} ${escapeHTML(documentData.number)}</title>
            <style>
                * { box-sizing: border-box; }

                body {
                    font-family: Arial, sans-serif;
                    padding: 45px;
                    color: #202432;
                    max-width: 1000px;
                    margin: auto;
                }

                h1 {
                    color: #2867e8;
                    margin-bottom: 8px;
                }

                .company-details p {
                    margin: 5px 0;
                    color: #687386;
                }

                .details {
                    display: flex;
                    justify-content: space-between;
                    gap: 30px;
                    margin: 40px 0;
                }

                .details h2 {
                    margin-bottom: 12px;
                }

                .details p {
                    margin: 7px 0;
                }

                table {
                    width: 100%;
                    border-collapse: collapse;
                    margin-top: 35px;
                }

                th, td {
                    padding: 13px;
                    border-bottom: 1px solid #ddd;
                    text-align: left;
                }

                th {
                    background: #f1f4f9;
                }

                .totals {
                    text-align: right;
                    margin-top: 30px;
                }

                .total {
                    font-size: 24px;
                    color: #2867e8;
                    font-weight: bold;
                }

                .notice {
                    margin-top: 45px;
                    padding: 15px;
                    background: #f1f4f9;
                    border-radius: 8px;
                    color: #596579;
                    font-size: 13px;
                }

                @page {
                    margin: 12mm;
                }

                @media print {
                    body {
                        padding: 10px;
                        margin: 0;
                    }
                }

                @media (max-width: 600px) {
                    body { padding: 20px; }
                    .details { flex-direction: column; }
                    th, td { padding: 7px; font-size: 12px; }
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
        localStorage.getItem("company_address") || "";
}

// --------------------------------
// INICIO DE LA APLICACIÓN
// --------------------------------

$("date").value = today();
$("number").value = nextNumber();

loadSettings();
addItem();
renderDashboard();
