import { Badge } from '@/components/ui/Badge';
import { formatINR } from '@/utils/currency';

export function BalanceBadge({ debtPaise = 0, creditPaise = 0 }) {
  if (debtPaise > 0) {
    return (
      <Badge variant="debt">
        Debt: {formatINR(debtPaise)}
      </Badge>
    );
  }
  if (creditPaise > 0) {
    return (
      <Badge variant="credit">
        Advance Credit: {formatINR(creditPaise)}
      </Badge>
    );
  }
  return <Badge variant="settled">Settled</Badge>;
}

export function TransactionStatusBadge({ status, outstandingBalancePaise = 0 }) {
  if (status === 'settled' || outstandingBalancePaise === 0) {
    return <Badge variant="settled">Settled</Badge>;
  }
  if (status === 'partial') {
    return <Badge variant="partial">Partial ({formatINR(outstandingBalancePaise)} due)</Badge>;
  }
  return <Badge variant="debt">Unpaid ({formatINR(outstandingBalancePaise)})</Badge>;
}
