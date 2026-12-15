import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { KeyRound, Loader2 } from "lucide-react";
import { joinTableByCode } from "@/lib/server-fns";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/common/Primitives";

export function JoinTableDialog({ trigger, initialCode = "" }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState(initialCode);

  useEffect(() => {
    if (initialCode) {
      setCode(initialCode);
      setOpen(true);
    }
  }, [initialCode]);

  const mutation = useMutation({
    mutationFn: () => joinTableByCode({ data: { code } }),
    onSuccess: (result) => {
      if (!result?.ok) {
        toast.error(result?.error || "Código inválido.");
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["tables"] });
      setOpen(false);
      toast.success(result.already ? "Você já participa desta mesa." : `Bem-vindo à mesa ${result.name}!`);
      navigate({ to: "/tables/$tableId", params: { tableId: result.tableId } });
    },
    onError: () => toast.error("Não foi possível entrar na mesa."),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Entrar com código</DialogTitle>
          <DialogDescription>Peça o código de seis caracteres ao mestre da campanha.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (code.trim().length < 4) {
              toast.error("Informe o código do convite.");
              return;
            }
            mutation.mutate();
          }}
        >
          <Field label="Código do convite">
            <input
              className="arcane-field text-center font-mono text-lg uppercase tracking-[0.4em]"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="ABC123"
              maxLength={12}
            />
          </Field>
          <Button type="submit" className="w-full" disabled={mutation.isPending}>
            {mutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}
            Entrar na mesa
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}