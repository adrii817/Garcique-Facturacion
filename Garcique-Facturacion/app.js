
const $ = id => document.getElementById(id);

let invoices = JSON.parse(localStorage.getItem("garcique_invoices") || "[]");
let clients = JSON.parse(localStorage.getItem("garcique_clients") || "[]");

function money(value) {
    return value.toLocaleString("es-ES", {
        style: "currency",
        currency: "EUR"
    });
}

function today() {
    return new Date().toISOString().slice(0, 10);
}

function nextNumber() {
    const year = new Date().getFullYear();
    const numbers = invoices
        .filter(i => i.number.startsWith(year + "-"))
        .map(i => Number(i.number.split("-")[1]) || 0);

    return `${year}-${String(Math.max(0, ...numbers) + 1).padStart(3, "0")}`;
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
        clients: "Clientes",
        settings: "Configuración"
    };

    $("page-title").textContent = titles[page];

    const nav = document.querySelector(`[data-page="${page}"]`);
    if (nav) nav.classList.add("active");

    if (page === "dashboard") renderDashboard();
    if (page === "invoices") renderInvoices();
    if (page === "clients") renderClients();
}

document.querySelectorAll(".nav").forEach(button => {
    button.addEventListener("click", () => {
        showPage(button.dataset.page);
    });
});

function addItem() {
    const row = document.createElement("tr");

    row.innerHTML = `
        <td><input class="description" placeholder="Descripción" required></td>
        <td><input class="quantity" type="number" min="0" step="0.01" value="1"></td>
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

    $("items").appendChild(row);

    row.querySelectorAll("input, select").forEach(input => {
        input.addEventListener("input", calculate);
    });

    row.querySelector(".remove").addEventListener("click", () => {
        row.remove();
        calculate();
    });

    calculate();
}

function calculate() {
    let subtotal = 0;
    let tax = 0;

    document.querySelectorAll("#items tr").forEach(row => {
        const quantity = Number(row.querySelector(".quantity").value) || 0;
        const price = Number(row.querySelector(".price").value) || 0;
        const vat = Number(row.querySelector(".vat").value) || 0;

        const base = quantity * price;

        subtotal += base;
        tax += base * vat / 100;
    });

    $("subtotal").textContent = money(subtotal);
    $("tax").textContent = money(tax);
    $("grand-total").textContent = money(subtotal + tax);

    return {
        subtotal,
        tax,
        total: subtotal + tax
    };
}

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

    const totals = calculate();

    const items = [...document.querySelectorAll("#items tr")].map(row => ({
        description: row.querySelector(".description").value,
        quantity: Number(row.querySelector(".quantity").value),
        price: Number(row.querySelector(".price").value),
        vat: Number(row.querySelector(".vat").value)
    }));

    if (!items.length || items.some(i =>
        !i.description.trim() || i.quantity <= 0 || i.price < 0
    )) {
        alert("Revisa los conceptos y sus cantidades.");
        return;
    }

    const invoice = {
        number: $("number").value,
        date: $("date").value,
        customer: $("customer").value,
        nif: $("nif").value,
        address: $("address").value,
        email: $("email").value,
        items,
        ...totals
    };

    if (invoices.some(i => i.number === invoice.number)) {
        alert("Ese número de factura ya existe.");
        return;
    }

    invoices.push(invoice);

    if (!clients.some(c => c.nif === invoice.nif && invoice.nif)) {
        clients.push({
            name: invoice.customer,
            nif: invoice.nif,
            address: invoice.address,
            email: invoice.email
        });
    }

    saveData();

    alert("Factura guardada correctamente.");
    printInvoice(invoice);
    showPage("dashboard");
});

function saveData() {
    localStorage.setItem("garcique_invoices", JSON.stringify(invoices));
    localStorage.setItem("garcique_clients", JSON.stringify(clients));
}

function renderDashboard() {
    $("total-sales").textContent = money(
        invoices.reduce((sum, i) => sum + i.total, 0)
    );

    $("invoice-count").textContent = invoices.length;
    $("client-count").textContent = clients.length;

    const recent = [...invoices].reverse().slice(0, 5);

    $("recent-invoices").innerHTML = recent.length
        ? recent.map(invoiceRow).join("")
        : "<p>No hay facturas todavía.</p>";
}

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

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function openInvoice(number) {
    const invoice = invoices.find(i => i.number === decodeURIComponent(number));
    if (invoice) printInvoice(invoice);
}

function printInvoice(invoice) {
    const company = {
        name: localStorage.getItem("company_name") || "Garcique C.B.",
        nif: localStorage.getItem("company_nif") || "",
        address: localStorage.getItem("company_address") || ""
    };

    const rows = invoice.items.map(item => `
        <tr>
            <td>${escapeHTML(item.description)}</td>
            <td>${item.quantity}</td>
            <td>${money(item.price)}</td>
            <td>${item.vat}%</td>
            <td>${money(item.quantity * item.price)}</td>
        </tr>
    `).join("");

    const html = `
        <!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <title>Factura ${escapeHTML(invoice.number)}</title>
            <style>
                body {
                    font-family: Arial, sans-serif;
                    padding: 45px;
                    color: #202432;
                }
                h1 { color: #2867e8; }
                .details {
                    display: flex;
                    justify-content: space-between;
                    margin: 40px 0;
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
                th { background: #f1f4f9; }
                .totals {
                    text-align: right;
                    margin-top: 30px;
                }
                .total { font-size: 24px; color: #2867e8; }
                @media print {
                    body { padding: 10px; }
                }
            </style>
        </head>
        <body>
            <h1>${escapeHTML(company.name)}</h1>
            <p>${escapeHTML(company.address)}</p>
            <p>NIF/CIF: ${escapeHTML(company.nif)}</p>

            <div class="details">
                <div>
                    <h2>FACTURA</h2>
                    <p>Número: ${escapeHTML(invoice.number)}</p>
                    <p>Fecha: ${escapeHTML(invoice.date)}</p>
                </div>
                <div>
                    <h3>Cliente</h3>
                    <p>${escapeHTML(invoice.customer)}</p>
                    <p>${escapeHTML(invoice.nif)}</p>
                    <p>${escapeHTML(invoice.address)}</p>
                    <p>${escapeHTML(invoice.email)}</p>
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
                <p>Base imponible: ${money(invoice.subtotal)}</p>
                <p>IVA: ${money(invoice.tax)}</p>
                <p class="total">TOTAL: ${money(invoice.total)}</p>
            </div>

            <script>window.onload = () => window.print();<\/script>
        </body>
        </html>
    `;

    const win = window.open("", "_blank");

    if (!win) {
        alert("Permite las ventanas emergentes para imprimir la factura.");
        return;
    }

    win.document.write(html);
    win.document.close();
}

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

document.querySelector('[data-page="dashboard"]').classList.add("active");

$("date").value = today();
$("number").value = nextNumber();

loadSettings();
addItem();
renderDashboard();
