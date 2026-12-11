import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { ExpenseForm } from './ExpenseForm';

describe('ExpenseForm', () => {
    it('chama onAdd com os dados preenchidos ao submeter', async () => {
        const user = userEvent.setup();
        const onAdd = vi.fn();
        render(<ExpenseForm onAdd={onAdd} />);

        await user.type(screen.getByPlaceholderText('Descrição'), 'Cinema');
        await user.type(screen.getByPlaceholderText('Valor'), '40');
        await user.type(screen.getByPlaceholderText('Categoria'), 'Lazer');
        await user.click(screen.getByText('Adicionar'));

        expect(onAdd).toHaveBeenCalledTimes(1);
        const chamadaComEsses = onAdd.mock.calls[0][0];
        expect(chamadaComEsses.description).toBe('Cinema');
        expect(chamadaComEsses.amount).toBe(40);
        expect(chamadaComEsses.category).toBe('Lazer');
    });

    it('limpa os campos depois de submeter', async () => {
        const user = userEvent.setup();
        render(<ExpenseForm onAdd={vi.fn()} />);

        const descInput = screen.getByPlaceholderText('Descrição') as HTMLInputElement;
        await user.type(descInput, 'Cinema');
        await user.type(screen.getByPlaceholderText('Valor'), '40');
        await user.type(screen.getByPlaceholderText('Categoria'), 'Lazer');
        await user.click(screen.getByText('Adicionar'));

        expect(descInput.value).toBe('');
    });

    it('preenche os campos quando recebe uma despesa para editar', () => {
        const editingExpense = {
            id: 1,
            description: 'Academia',
            amount: 89.9,
            category: 'Saúde',
            date: '2026-07-01',
        };

        render(<ExpenseForm onAdd={vi.fn()} editingExpense={editingExpense} />);

        expect(screen.getByPlaceholderText('Descrição')).toHaveValue('Academia');
        expect(screen.getByPlaceholderText('Valor')).toHaveValue(89.9);
        expect(screen.getByText('Salvar edição')).toBeInTheDocument();
    });

    it('chama onCancelEdit ao clicar em cancelar durante edição', async () => {
        const user = userEvent.setup();
        const onCancelEdit = vi.fn();
        const editingExpense = {
            id: 1,
            description: 'Academia',
            amount: 89.9,
            category: 'Saúde',
            date: '2026-07-01',
        };

        render(<ExpenseForm onAdd={vi.fn()} editingExpense={editingExpense} onCancelEdit={onCancelEdit} />);
        await user.click(screen.getByText('Cancelar'));

        expect(onCancelEdit).toHaveBeenCalledTimes(1);
    });

    describe('sugestão de categoria', () => {
        it('preenche a categoria quando a sugestão é automática', async () => {
            const user = userEvent.setup();
            const suggestCategory = vi.fn().mockResolvedValue({
                description: 'Posto Hum', suggestedCategory: 'Gasolina', confidence: 0.95, source: 'ia', autoApply: true,
            });
            render(<ExpenseForm onAdd={vi.fn()} suggestCategory={suggestCategory} />);

            await user.type(screen.getByPlaceholderText('Descrição'), 'Posto Hum');
            await user.click(screen.getByPlaceholderText('Valor'));

            expect(await screen.findByDisplayValue('Gasolina')).toBeInTheDocument();
            expect(suggestCategory).toHaveBeenCalledWith('Posto Hum');
        });

        it('com pouca certeza, mostra um botão e só preenche ao clicar', async () => {
            const user = userEvent.setup();
            const suggestCategory = vi.fn().mockResolvedValue({
                description: 'Big Lar', suggestedCategory: 'Presentes', confidence: 0.6, source: 'ia', autoApply: false,
            });
            render(<ExpenseForm onAdd={vi.fn()} suggestCategory={suggestCategory} />);

            await user.type(screen.getByPlaceholderText('Descrição'), 'Big Lar');
            await user.click(screen.getByPlaceholderText('Valor'));
            const botao = await screen.findByRole('button', { name: /Usar “Presentes”/ });

            expect(screen.getByPlaceholderText('Categoria')).toHaveValue('');
            await user.click(botao);
            expect(screen.getByPlaceholderText('Categoria')).toHaveValue('Presentes');
        });

        it('não pede sugestão se a categoria já foi digitada', async () => {
            const user = userEvent.setup();
            const suggestCategory = vi.fn();
            render(<ExpenseForm onAdd={vi.fn()} suggestCategory={suggestCategory} />);

            await user.type(screen.getByPlaceholderText('Categoria'), 'Lazer');
            await user.type(screen.getByPlaceholderText('Descrição'), 'Cinema');
            await user.click(screen.getByPlaceholderText('Valor'));

            expect(suggestCategory).not.toHaveBeenCalled();
        });

        it('não pede sugestão ao editar um gasto', async () => {
            const user = userEvent.setup();
            const suggestCategory = vi.fn();
            const editingExpense = { id: 1, description: 'Academia', amount: 89.9, category: '', date: '2026-07-01' };
            render(<ExpenseForm onAdd={vi.fn()} editingExpense={editingExpense} suggestCategory={suggestCategory} />);

            await user.click(screen.getByPlaceholderText('Descrição'));
            await user.click(screen.getByPlaceholderText('Valor'));

            expect(suggestCategory).not.toHaveBeenCalled();
        });

        it('ao adicionar, envia o feedback com o que foi sugerido e o que foi escolhido', async () => {
            const user = userEvent.setup();
            const onSuggestionFeedback = vi.fn();
            const suggestCategory = vi.fn().mockResolvedValue({
                description: 'Big Lar', suggestedCategory: 'Presentes', confidence: 0.6, source: 'ia', autoApply: false,
            });
            render(<ExpenseForm onAdd={vi.fn()} suggestCategory={suggestCategory} onSuggestionFeedback={onSuggestionFeedback} />);

            await user.type(screen.getByPlaceholderText('Descrição'), 'Big Lar');
            await user.click(screen.getByPlaceholderText('Valor'));
            await screen.findByRole('button', { name: /Usar “Presentes”/ });
            await user.type(screen.getByPlaceholderText('Valor'), '50');
            await user.type(screen.getByPlaceholderText('Categoria'), 'Lazer');
            await user.click(screen.getByText('Adicionar'));

            expect(onSuggestionFeedback).toHaveBeenCalledWith([
                { description: 'Big Lar', suggestedCategory: 'Presentes', chosenCategory: 'Lazer', confidence: 0.6, source: 'ia' },
            ]);
        });
    });
});
