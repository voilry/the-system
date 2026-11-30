package com.thesystem.app

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

/**
 * Registers the native bridge.
 *
 * BaseReactPackage is the lazy-loading path the New Architecture uses, so the
 * module is only built when JavaScript asks for it. The package is added by
 * hand in MainApplication because it belongs to the app, not to a library.
 */
class SystemNativePackage : BaseReactPackage() {
    override fun getModule(
        name: String,
        reactContext: ReactApplicationContext,
    ): NativeModule? =
        if (name == SystemNativeModule.NAME) {
            SystemNativeModule(reactContext)
        } else {
            null
        }

    override fun getReactModuleInfoProvider(): ReactModuleInfoProvider =
        ReactModuleInfoProvider {
            mapOf(
                SystemNativeModule.NAME to
                    ReactModuleInfo(
                        SystemNativeModule.NAME,
                        SystemNativeModule::class.java.name,
                        false,
                        false,
                        false,
                        false,
                    ),
            )
        }
}
