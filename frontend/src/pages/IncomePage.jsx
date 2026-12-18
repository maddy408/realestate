import IncomeExpenseManager from '../components/IncomeExpenseManager';
import { incomeApi } from '../api/incomeExpenseApi';
import { useT } from '../support/i18n';

export default function IncomePage() {
  const t = useT();
  return <IncomeExpenseManager kind="income" api={incomeApi} title={t('income')} />;
}
