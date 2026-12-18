import IncomeExpenseManager from '../components/IncomeExpenseManager';
import { expenseApi } from '../api/incomeExpenseApi';
import { useT } from '../support/i18n';

export default function ExpensePage() {
  const t = useT();
  return <IncomeExpenseManager kind="expense" api={expenseApi} title={t('expense')} />;
}
