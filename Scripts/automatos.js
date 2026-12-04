const canvas = document.getElementById("af-canvas");
const btnConnect = document.getElementById("btn-connect");
const resultadoBox = document.getElementById("af-result-box");
const resultadoTexto = document.getElementById("af-result-text");
const stepBar = document.getElementById("af-step-bar");
const tape = document.getElementById("af-tape");
const stepInfo = document.getElementById("af-step-info");
const multiResultados = document.getElementById("af-multi-resultados");
const multiTbody = document.getElementById("af-multi-tbody");

// indicadores de cada estado
let estadoSelecionado = null;
let conexaoSelecionada = null; // guarda a seta clicada para poder apagar depois
let estadoInicial = null; // o estado inicial é unico
const estadosFinais = new Set(); // podem existir vários estados finais

// lista de transicoes definida por { origem: "q0", destino: "q1", simbolo: "a" }
let transicoes = [];

let modoConexao = false;
let origemConexao = null;

// controle da simulacao passo a passo
let passosSimulacao = [];
let indicePasso = -1;
let cadeiaSimulada = "";


// instanciando o jsPlump
let jp = null;

jsPlumb.ready(() => {
    jp = jsPlumb.getInstance({
        Container: "af-canvas", // local onde tem o quadro
        Connector: ["StateMachine", { curviness: 20 }],
        Endpoint: ["Dot", { radius: 3 }],
        PaintStyle: { stroke: "cornflowerblue", strokeWidth: 2 },
        ConnectionOverlays: [
            ["Arrow", { location: 1, width: 10, length: 10 }]
        ]
    });

    //clicar na seta seleciona ela quando nao estiver conectando
    jp.bind("click", (conn, e) => {
        if(e) {
            e.stopPropagation();
        }
        if(!modoConexao) {
            selecionarConexao(conn);
        }
    });
});

// tira a marcacao visual da conexao selecionada
function desselecionarConexao() {
    if(conexaoSelecionada) {
        // Verifica se a conexao ainda existe no jsPlumb antes de mexer no estilo
        if(jp && jp.getAllConnections().includes(conexaoSelecionada)) {
            conexaoSelecionada.setPaintStyle({ stroke: "cornflowerblue", strokeWidth: 2 });
            const ov = conexaoSelecionada.getOverlay("rotulo");
            if(ov && ov.getElement && ov.getElement()) {
                ov.getElement().classList.remove("selecionada");
            }
        }
        conexaoSelecionada = null;
    }
}

// Selecionando uma transicao pra usuario conseguir remover
function selecionarConexao(conn) {
    selecionarEstado(null);

    if(conn) {
        conexaoSelecionada = conn;
        conn.setPaintStyle({ stroke: "#3978c5", strokeWidth: 3.5 });
        const ov = conn.getOverlay("rotulo");
        if(ov && ov.getElement && ov.getElement()) {
            ov.getElement().classList.add("selecionada");
        }
    }
}

// função de selecionar estado
function selecionarEstado(id) {
    desselecionarConexao();

    document.querySelectorAll(".estado").forEach(el => {
        el.classList.remove("selecionado");
    });

    estadoSelecionado = id;

    if(id != null) {
        document.getElementById(id).classList.add("selecionado");
    }
}

//pega o menor numero qX disponivel, assim reaproveita q0, q1... quando algum estado for apagado
function proximoIndiceEstado() {
    let i = 0;
    while(document.getElementById(`q${i}`)) {
        i++;
    }
    return i;
}

//funcao de adicionar estado
function adicionarEstado() {
    limparSimulacaoSeAtiva();
    const indice = proximoIndiceEstado();
    const id = `q${indice}`;

    //cria o div e coloca o conteudo e id como q{indice}
    const div = document.createElement("div");
    div.classList.add("estado");
    div.id = id;
    div.textContent = id;

    // espalha os estados novos pra nao nascer tudo empilhado no mesmo ponto
    div.style.left = `${40 + ((indice + 1) * 70) % 550}px`;
    div.style.top = `${60 + ((indice + 1) * 50) % 320}px`;

    div.addEventListener("click", (e) => {
        e.stopPropagation(); //impede o clique de cair no canvas e acabar desmarcando o estado

        if(modoConexao != false) {
            tratarCliqueConexao(id);
        } else {
            selecionarEstado(id);
        }
    });

    canvas.appendChild(div);

    // deica possivel arrastar o estado
    jp.draggable(div, {containment: "parent"});

    // Se for o primeiro estado criado, já define como inicial
    if(!estadoInicial) {
        estadoSelecionado = id;
        definirInicial();
    }

    selecionarEstado(id);
}

// Liga ou desliga o modo de ligacao e limpa selecao antiga pro usuario escolher a origem
function alternarModoConexao() {
    if(modoConexao == true) {
        modoConexao = false;
    } else {
        modoConexao = true;
    }

    origemConexao = null;
    selecionarEstado(null);
    btnConnect.classList.toggle("ativo", modoConexao);
}

// 1o clique guarda a origem; 2o clique define o destino e pergunta o simbolo
function tratarCliqueConexao(idClicado) {
    if(origemConexao === null) {
        origemConexao = idClicado;
        selecionarEstado(idClicado);
        return;
    }

    const origem = origemConexao;
    const destino = idClicado;
    let entrada = window.prompt(`Símbolo da transição de ${origem} para ${destino} (deixe vazio para ε):`, "a");
    // Se cancelou o prompt
    if(entrada === null) {
        origemConexao = null;
        alternarModoConexao();
        return;
    }

    const simbolo = entrada.trim();
    criarTransicao(origem, destino, simbolo);
    origemConexao = null;
    alternarModoConexao();
}

function criarTransicao(origem, destino, simbolo) {
    // evita criar uma transicao que já existe
    const jaExiste = transicoes.some(
        t => t.origem === origem && t.destino === destino && t.simbolo === simbolo
    );

    if(jaExiste) {
        return;
    }

    limparSimulacaoSeAtiva();
    transicoes.push({ origem, destino, simbolo });
    //junta todos os simbolos entre esse mesmo par origem->destino na mesma etiqueta
    const simbolosPar = transicoes
        .filter(t => t.origem === origem && t.destino === destino)
        .map(t => (t.simbolo === "" ? "ε" : t.simbolo))
        .join(", ");
    // Reutiliza a seta do jsPlumb se ja existir ligacao entre os dois estados, evitando setas sobrepostas
    const conexoesExistentes = jp.getConnections({ source: origem, target: destino });
    if(conexoesExistentes.length > 0) {
        const overlay = conexoesExistentes[0].getOverlay("rotulo");
        if(overlay) overlay.setLabel(simbolosPar);
    } else {
        jp.connect({
            source: origem,
            target: destino,
            anchor: "Continuous",
            overlays: [
                ["Label", { label: simbolosPar, id: "rotulo", cssClass: "rotulo-transicao" }]
            ]
        });
    }
}

// Função que define o estado como estado inicial
function definirInicial() {
    if(!estadoSelecionado) {
        // caso o usuario tenha clicado em estado inicial sem selecionar um estado
        window.alert("Selecione um estado primeiro!")
        return;
    }

    // como o estado inicial é único, quando um novo estado inicial for adicionado
    // é necessário remover o antigo
    limparSimulacaoSeAtiva();
    if(estadoInicial) {
        const antigo = document.getElementById(estadoInicial);
        if(antigo) {
            antigo.classList.remove("inicial");
        }
    }

    estadoInicial = estadoSelecionado;
    document.getElementById(estadoInicial).classList.add("inicial");
}

// Marcar e descmarcar estados finais
function alternarFinal() {
    if(!estadoSelecionado) {
        window.alert("Selecione um estado primeiro!")
        return;
    }

    const elemento = document.getElementById(estadoSelecionado);
    limparSimulacaoSeAtiva();

    //se for estado final, remove ele como estado final
    if(estadosFinais.has(estadoSelecionado)){
        estadosFinais.delete(estadoSelecionado);
        elemento.classList.remove("final");
    //se nao for estado final, marca ele como um
    } else {
        estadosFinais.add(estadoSelecionado);
        elemento.classList.add("final");
    }
}

// excluir o estado selecionado ou a transicao selecionada
function excluirSelecionado() {
    if(!estadoSelecionado) {
        if(!conexaoSelecionada) {
            return;
        }

        const conn = conexaoSelecionada;
        const origem = conn.sourceId;
        const destino = conn.targetId;
        const transicoesPar = transicoes.filter(t => t.origem === origem && t.destino === destino);

        limparSimulacaoSeAtiva();

        //se so tem 1 simbolo na seta ja apaga direto
        if(transicoesPar.length <= 1) {
            transicoes = transicoes.filter(t => !(t.origem === origem && t.destino === destino));
            desselecionarConexao();
            jp.deleteConnection(conn);
            return;
        }

        // Quando tiver mais de um simbolo na mesma seta, pergunta qual remover
        const listaSimbolos = transicoesPar
            .map(t => (t.simbolo === "" ? "ε" : t.simbolo))
            .join(", ");

        const resposta = window.prompt(
            `Símbolos nessa transição (${origem} → ${destino}): ${listaSimbolos}\nDigite o símbolo para remover (ou deixe vazio para apagar todos):`
        );

        if(resposta === null) {
            return;
        }

        const entrada = resposta.trim();

        //vazio significa remover todas as transições desse par
        if(entrada === "") {
            transicoes = transicoes.filter(t => !(t.origem === origem && t.destino === destino));
            desselecionarConexao();
            jp.deleteConnection(conn);
            return;
        }

        const simboloAlvo = entrada === "ε" ? "" : entrada;
        const existeSimbolo = transicoesPar.some(t => t.simbolo === simboloAlvo);

        if(!existeSimbolo) {
            window.alert("Símbolo não encontrado nessa transição!");
            return;
        }

        transicoes = transicoes.filter(
            t => !(t.origem === origem && t.destino === destino && t.simbolo === simboloAlvo)
        );

        const restantes = transicoes.filter(t => t.origem === origem && t.destino === destino);
        if(restantes.length === 0) {
            desselecionarConexao();
            jp.deleteConnection(conn);
        } else {
            //atualizando o rotulo com o que sobrou
            const simbolosRestantes = restantes
                .map(t => (t.simbolo === "" ? "ε" : t.simbolo))
                .join(", ");
            const overlay = conn.getOverlay("rotulo");
            if(overlay) {
                overlay.setLabel(simbolosRestantes);
            }
        }
        return;
    }

    const id = estadoSelecionado;
    limparSimulacaoSeAtiva();

    // remove a div e todas as setas ligadas a ela no jsPlumb
    jp.remove(id);

    // deixa so as transições que nao saem nem entram no estado apagado
    transicoes = transicoes.filter(function(t) {
        return t.origem !== id && t.destino !== id;
    });


    // Remove das marcações de final e inicial
    estadosFinais.delete(id);
    if(estadoInicial === id) {
        estadoInicial = null;
    }
    if(origemConexao === id) {
        origemConexao = null;
    }

    estadoSelecionado = null;
}

//limpar o grafo inteiro
function limparGrafo() {
    // deleta tudo
    jp.empty("af-canvas");

    //reseta as variáveis
    estadoSelecionado = null;
    conexaoSelecionada = null;
    estadoInicial = null;
    estadosFinais.clear();
    transicoes = [];

    modoConexao = false;
    origemConexao = null;
    btnConnect.classList.remove("ativo");

    if(multiTbody) multiTbody.innerHTML = "";
    if(multiResultados) multiResultados.classList.add("oculto");

    resetarSimulacao();
}

function limparSimulacaoSeAtiva() {
    if(passosSimulacao.length > 0) {
        resetarSimulacao();
    }
}

//calcula o fecho vazio a partir dos estados iniciais e guarda as setas usadas
function fechoEpsilon(estadosIniciais) {
    const fecho = new Set(estadosIniciais);
    const fila = [...fecho];
    const arestas = [];

    //usa fila pra seguir transicoes vazias em cadeia e o Set fecho pra nao entrar em loop infinito
    while(fila.length > 0) {
        const atual = fila.pop();

        for(const t of transicoes) {
            if(t.origem === atual && t.simbolo === "") { // transicao vazia
                arestas.push({ origem: t.origem, destino: t.destino });
                if(!fecho.has(t.destino)) {
                    fecho.add(t.destino);
                    fila.push(t.destino);
                }
            }
        }
    }

    return { estados: fecho, arestas };
}

// gera todos os passos da simulação por conjunto de estados ativos
function gerarPassos(cadeia) {
    const inicial = fechoEpsilon([estadoInicial]);
    // passo 0 antes de ler qualquer letra
    const passos = [{
        indiceChar: -1,
        simbolo: null,
        estados: inicial.estados,
        arestas: inicial.arestas
    }];

    let ativos = inicial.estados;

    // anda letra por letra da palavra
    for(let i = 0; i < cadeia.length; i++) {
        const ch = cadeia[i];
        const proximos = new Set();
        const arestasPasso = [];

        for(const orig of ativos) {
            for(const t of transicoes) {
                if(t.origem === orig && t.simbolo === ch) {
                    proximos.add(t.destino);
                    arestasPasso.push({ origem: t.origem, destino: t.destino });
                }
            }
        }

        const fecho = fechoEpsilon(proximos);
        ativos = fecho.estados;

        // junta as setas do caractere com as setas vazias alcancadas logo depois
        passos.push({
            indiceChar: i,
            simbolo: ch,
            estados: ativos,
            arestas: arestasPasso.concat(fecho.arestas)
        });

        //se nao sobrou nenhum estado ativo, ja para por aqui pois travou
        if(ativos.size === 0) {
            break;
        }
    }

    return passos;
}

//tira os destaques da simulação nos estados e volta as setas pro padrao
function limparVisualSimulacao() {
    document.querySelectorAll(".estado").forEach(el => {
        el.classList.remove("sim-ativo", "sim-aceito", "sim-rejeitado");
    });

    if(jp) {
        jp.getAllConnections().forEach(conn => {
            conn.setPaintStyle({ stroke: "cornflowerblue", strokeWidth: 2 });
        });
    }
}

// zera tudo da simulacao e esconde a barra
function resetarSimulacao() {
    passosSimulacao = [];
    indicePasso = -1;
    cadeiaSimulada = "";

    limparVisualSimulacao();
    stepBar.classList.add("oculto");
    tape.innerHTML = "";
    stepInfo.textContent = "";

    resultadoTexto.textContent = "Aguardando simulação...";
    resultadoTexto.style.color = "";
}

//desenhando a fita com cada letra da cadeia
function atualizarFita(cadeia, indiceChar) {
    tape.innerHTML = "";

    // caso a palavra seja vazia mostra so o simbolo ε
    if(cadeia.length === 0) {
        const span = document.createElement("span");
        span.className = "tape-char atual";
        span.textContent = "ε";
        tape.appendChild(span);
        return;
    }

    for(let i = 0; i < cadeia.length; i++) {
        const span = document.createElement("span");
        span.className = "tape-char";
        span.textContent = cadeia[i];

        //cinza pro que ja foi lido, azul na letra atual sendo processada
        if(i < indiceChar) {
            span.classList.add("lido");
        } else if(i === indiceChar) {
            span.classList.add("atual");
        }

        tape.appendChild(span);
    }
}

//Formata conjunto de estados tipo {q0, q1} ou ∅
function formatarConjuntoEstados(estadosSet) {
    if(!estadosSet || estadosSet.size === 0) {
        return "∅";
    }
    return "{" + Array.from(estadosSet).join(", ") + "}";
}

// roda uma cadeia inteira e devolve se aceitou e os passos
function avaliarCadeia(cadeia) {
    const passos = gerarPassos(cadeia);
    const ultimo = passos[passos.length - 1];
    const leuTudo = cadeia.length === 0 || ultimo.indiceChar === cadeia.length - 1;
    const aceita = leuTudo && Array.from(ultimo.estados).some(id => estadosFinais.has(id));
    return { passos, ultimo, aceita };
}

// Mostra um passo especifico destacando estados, setas, fita e status
function mostrarPasso(idx) {
    const passo = passosSimulacao[idx];
    // So aceita se estiver no ultimo passo, leu a cadeia inteira e algum estado ativo for final
    const ehUltimo = idx === passosSimulacao.length - 1;
    const leuTodaCadeia = cadeiaSimulada.length === 0 || passo.indiceChar === cadeiaSimulada.length - 1;
    const aceita = ehUltimo && leuTodaCadeia && Array.from(passo.estados).some(id => estadosFinais.has(id));

    limparVisualSimulacao();
    stepBar.classList.remove("oculto");
    atualizarFita(cadeiaSimulada, passo.indiceChar);

    //amarelo enquanto simula, verde se aceito e vermelho se rejeitou
    const classeEstado = !ehUltimo ? "sim-ativo" : (aceita ? "sim-aceito" : "sim-rejeitado");
    const corSeta = !ehUltimo ? "#ca8a04" : (aceita ? "#16a34a" : "#dc2626");

    passo.estados.forEach(id => {
        const el = document.getElementById(id);
        if(el) {
            el.classList.add(classeEstado);
        }
    });

    if(jp) {
        passo.arestas.forEach(({ origem, destino }) => {
            jp.getConnections({ source: origem, target: destino }).forEach(conn => {
                conn.setPaintStyle({ stroke: corSeta, strokeWidth: 3.5 });
            });
        });
    }

    const listaEstados = passo.estados.size > 0
        ? formatarConjuntoEstados(passo.estados)
        : "∅ (sem transição)";

    if(idx === 0) {
        stepInfo.textContent = `Início: ${listaEstados}`;
    } else {
        stepInfo.textContent = `Passo ${idx}: leu '${passo.simbolo}' → ${listaEstados}`;
    }

    if(!ehUltimo) {
        resultadoTexto.textContent = `Simulando passo ${idx}/${passosSimulacao.length - 1}...`;
        resultadoTexto.style.color = "#ca8a04";
    } else if(aceita) {
        resultadoTexto.textContent = "Cadeia Aceita!";
        resultadoTexto.style.color = "#16a34a";
    } else {
        resultadoTexto.textContent = "Cadeia Rejeitada.";
        resultadoTexto.style.color = "#dc2626";
    }
}

// começa a simulacao do zero no passo 0
function iniciarSimulacao() {
    if(!estadoInicial) {
        window.alert("Defina um estado inicial antes de simular!");
        return;
    }

    selecionarEstado(null);

    cadeiaSimulada = document.getElementById("input-cadeia").value;
    passosSimulacao = gerarPassos(cadeiaSimulada);
    indicePasso = 0;

    mostrarPasso(indicePasso);
}

//volta um passo se ainda nao tiver no inicio
function voltarPassoManual() {
    if(passosSimulacao.length === 0 || indicePasso <= 0) {
        return;
    }

    indicePasso--;
    mostrarPasso(indicePasso);
}

// avança um passo manual
function avancarPassoManual() {
    const cadeiaAtual = document.getElementById("input-cadeia").value;
    // Volta pro passo 0 caso nao tenha comecado, mudou a palavra ou ja terminou
    const precisaReiniciar = passosSimulacao.length === 0
        || cadeiaAtual !== cadeiaSimulada
        || indicePasso >= passosSimulacao.length - 1;

    if(precisaReiniciar) {
        iniciarSimulacao();
        return;
    }

    indicePasso++;
    mostrarPasso(indicePasso);
}

//executa a simulacao inteira de uma vez mostrando o resultado final
function simularUnica() {
    if(!estadoInicial) {
        window.alert("Defina um estado inicial antes de simular!");
        return;
    }

    selecionarEstado(null);

    cadeiaSimulada = document.getElementById("input-cadeia").value;
    passosSimulacao = gerarPassos(cadeiaSimulada);
    indicePasso = passosSimulacao.length - 1;

    mostrarPasso(indicePasso);
}

// Testando varias cadeias de uma vez e montando a tabela
function simularMultiplasEntradas() {
    if(!estadoInicial) {
        window.alert("Defina um estado inicial antes de simular!");
        return;
    }

    const texto = document.getElementById("input-multiplas").value;
    if(texto === "") {
        window.alert("Digite pelo menos uma cadeia para testar!");
        return;
    }

    const linhas = texto.replace(/\r/g, "").split("\n");
    //tira linha vazia sobrando no final se tiver mais de uma linha
    while(linhas.length > 1 && linhas[linhas.length - 1] === "") {
        linhas.pop();
    }

    multiTbody.innerHTML = "";

    for(const linha of linhas) {
        // aceita ε digitado direto como cadeia vazia
        const cadeia = linha.trim() === "ε" ? "" : linha;
        const res = avaliarCadeia(cadeia);

        const tr = document.createElement("tr");

        const tdCadeia = document.createElement("td");
        tdCadeia.textContent = cadeia === "" ? "ε" : cadeia;

        const tdEstados = document.createElement("td");
        tdEstados.textContent = formatarConjuntoEstados(res.ultimo.estados);

        const tdResultado = document.createElement("td");
        const badge = document.createElement("span");
        badge.className = "multi-badge " + (res.aceita ? "multi-aceita" : "multi-rejeitada");
        badge.textContent = res.aceita ? "Aceita" : "Rejeitada";
        tdResultado.appendChild(badge);

        tr.appendChild(tdCadeia);
        tr.appendChild(tdEstados);
        tr.appendChild(tdResultado);
        multiTbody.appendChild(tr);
    }

    multiResultados.classList.remove("oculto");
}

// Limpa area de multiplas entradas e esconde tabela
function limparMultiplas() {
    document.getElementById("input-multiplas").value = "";
    multiTbody.innerHTML = "";
    multiResultados.classList.add("oculto");
}

// Eventos dos botoes
document.getElementById("btn-add-state").addEventListener("click", adicionarEstado);
document.getElementById("btn-connect").addEventListener("click", alternarModoConexao);
document.getElementById("btn-set-start").addEventListener("click", definirInicial);
document.getElementById("btn-toggle-final").addEventListener("click", alternarFinal);
document.getElementById("btn-delete").addEventListener("click", excluirSelecionado);
document.getElementById("btn-clear").addEventListener("click", limparGrafo);
document.getElementById("btn-simular-unica").addEventListener("click", simularUnica);
document.getElementById("btn-simular").addEventListener("click", iniciarSimulacao);
document.getElementById("btn-passo-anterior").addEventListener("click", voltarPassoManual);
document.getElementById("btn-passo").addEventListener("click", avancarPassoManual);
document.getElementById("btn-reset-sim").addEventListener("click", resetarSimulacao);
document.getElementById("btn-simular-multiplas").addEventListener("click", simularMultiplasEntradas);
document.getElementById("btn-limpar-multiplas").addEventListener("click", limparMultiplas);
document.getElementById("input-cadeia").addEventListener("keydown", (e) => {
    if(e.key === "Enter") {
        avancarPassoManual();
    }
});
//clicar fora desmarca o estado ou a conexao selecionada
canvas.addEventListener("click", (e) => {
    if(e.target === canvas) {
        selecionarEstado(null);
    }
});