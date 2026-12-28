package io.github.silasfribeiro.zupi;

import com.google.androidbrowserhelper.locationdelegation.LocationDelegationExtraCommandHandler;
import com.google.androidbrowserhelper.trusted.DelegationService;

/** Entrega a localização do Android para o Zupi aberto dentro do app (o Chrome pede a este serviço). */
public class ServicoZupi extends DelegationService {
    @Override
    public void onCreate() {
        super.onCreate();
        registerExtraCommandHandler(new LocationDelegationExtraCommandHandler());
    }
}
