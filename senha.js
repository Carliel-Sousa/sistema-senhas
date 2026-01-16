// 1. Configurações iniciais e recuperação de histórico local
let historicoSalvo = localStorage.getItem('historicoHTML') || "";

window.onload = function() {
    if (document.getElementById('listaUl')) {
        document.getElementById('listaUl').innerHTML = historicoSalvo;
    }
};

// 2. Função de Som (Beep)
function tocarBeep() {
    // 1. Criamos o contexto
    const context = new (window.AudioContext || window.webkitAudioContext)();
    
    // 2. TRUQUE: Se o navegador bloqueou o áudio, isso tenta "acordar" ele
    if (context.state === 'suspended') {
        context.resume();
    }

    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(880, context.currentTime);
    oscillator.connect(gain);
    gain.connect(context.destination);

    oscillator.start();
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.5);
    oscillator.stop(context.currentTime + 0.5);
}

// 3. Função de Voz
function falarSenha(tipo, numero, guiche) {
    const t = tipo === 'N' ? "Normal" : "Preferencial";
    const msg = new SpeechSynthesisUtterance(`Senha ${t}, ${numero}. Guichê ${guiche}`);
    msg.lang = 'pt-BR';
    window.speechSynthesis.speak(msg);
}

// 4. Função para adicionar ao histórico
function adicionarAoHistorico(tipo, numero, guiche) {
    const lista = document.getElementById('listaUl');
    if (!lista) return;

    const item = document.createElement('li');
    item.innerHTML = `<strong>${tipo}${numero}</strong> <span>G: ${guiche}</span>`;
    
    lista.insertBefore(item, lista.firstChild);
    
    // Mantém apenas as últimas 5 no histórico para não poluir a TV
    if (lista.children.length > 5) {
        lista.removeChild(lista.lastChild);
    }

    localStorage.setItem('historicoHTML', lista.innerHTML);
}

function gerarSenha(tipo) {
    // Pega o número do guichê do campo de texto
    const guicheDigitado = document.getElementById('inputGuiche').value;
    const guicheFormatado = guicheDigitado.toString().padStart(2, '0');

    db.ref('contadores/' + tipo).transaction((valor) => {
        return (valor || 0) + 1;

    }).then((res) => {
        const num = res.snapshot.val().toString().padStart(3, '0');
        
        // ENVIA PARA O FIREBASE
        db.ref('chamadaAtual').set({
            sigla: tipo,
            numero: num,
            guiche: guicheFormatado, // <--- Aqui garante que o guichê vai para a nuvem
            timestamp: Date.now()
        });
    });
}

// 5. ESCUTAR O FIREBASE (A parte principal da TV)
// Isso deve rodar fora de qualquer outra função
// OUVINTE DO FIREBASE
db.ref('chamadaAtual').on('value', (snapshot) => {
    const dados = snapshot.val();
    
    if (dados) {
        // Se o número for 000, significa que o sistema foi zerado
        if (dados.numero === "000" || dados.sigla === "-") {
            document.getElementById('sigla').innerText = "-";
            document.getElementById('numeroSenha').innerText = "000";
            document.getElementById('numeroGuiche').innerText = "00";
            console.log("Sistema zerado pela administração.");

            // Limpa o histórico da tela e do navegador
            document.getElementById('listaUl').innerHTML = "";
            localStorage.removeItem('historicoHTML');

            return; // Para a execução aqui (não toca som nem fala)
        }

        // Se NÃO for 000, segue o processo normal de chamada
        document.getElementById('sigla').innerText = dados.sigla;
        document.getElementById('numeroSenha').innerText = dados.numero;
        document.getElementById('numeroGuiche').innerText = dados.guiche;

        tocarBeep();
        falarSenha(dados.sigla, dados.numero, dados.guiche);
        adicionarAoHistorico(dados.sigla, dados.numero, dados.guiche);
    }
});

function chamarNovamente() {
    // Apenas atualiza o timestamp da senha atual. 
    // A TV vai perceber a mudança e tocar o som de novo.
    db.ref('chamadaAtual').once('value').then((snapshot) => {
        const dados = snapshot.val();
        if (dados) {
            dados.timestamp = Date.now();
            db.ref('chamadaAtual').set(dados);
        }
    });
}

function resetarSistema() {
    if (confirm("Deseja realmente zerar todos os números? Isso afetará a TV e os contadores.")) {
        
        // Criamos o objeto de reset
        const dadosReset = {
            contadores: { N: 0, P: 0 },
            chamadaAtual: { 
                sigla: "-", 
                numero: "000", 
                guiche: "00", 
                timestamp: Date.now() 
            }
        };

        // Usamos .set() para sobrescrever a raiz do banco com os valores zerados
        db.ref('/').set(dadosReset)
            .then(() => {
                alert("Sistema zerado com sucesso!");
                // Opcional: recarrega a página para limpar o visual do atendente
                location.reload(); 
            })
            .catch((erro) => {
                console.error("Erro ao zerar:", erro);
                alert("Erro ao zerar: " + erro.message);
            });
    }
}