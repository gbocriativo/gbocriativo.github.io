# Geradores dos radares em PDF

- `radar-clientes.py`: radares diários e semanais dos clientes. Página única comprida (leitura no celular), cores por cliente no campo `tema` do JSON. Uso: `python3 radar-clientes.py dados.json saida.pdf`. O formato do JSON está no topo do arquivo.
- `radar-gabriel.py`: radar diário do Gabriel (paleta gbocriativo).

Usam Playwright (Chromium) e a fonte Poppins instalada no sistema. Nenhum dado de cliente fica aqui: o conteúdo é montado na hora pela tarefa agendada.
